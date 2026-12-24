#!/usr/bin/env node
// 서비스 전체를 한 명령으로 띄운다: node scripts/dev.mjs
// 순서: Django 백엔드(8000, 아틀라스·커뮤니티·플래너 API) -> 프론트엔드(5173).
// 앞 서버가 응답해야 다음 서버를 띄우고, 둘 다 떴을 때 브라우저를 연다. Ctrl+C로 둘을 함께 끈다.
//
// 옵션: --no-open  브라우저를 열지 않는다
//       --low-mem  백엔드 파일 감시(--reload) 중복 프로세스를 생략해 메모리를 절약한다
//       --timeout=<초>  서버 하나가 뜰 때까지 기다리는 시간(기본 120)
//       --snapshot=<폴더>  보관한 RAG 데이터 중 빠진 항목을 복원한다
//       --export-snapshot=<새 폴더>  로컬 RAG 데이터를 내보낸다
//       --setup-only  설정을 준비하고 서버를 띄우지 않는다
//       --local-community  Constellation 글을 배포 서버 대신 로컬 DB에서 읽고 쓴다
//       --front-port=<번호> --api-port=<번호>  포트를 바꾼다(기본 5173, 8000)
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IS_WIN = process.platform === "win32";
const args = process.argv.slice(2);
const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const OPEN_BROWSER = !args.includes("--no-open");
// --low-mem: Django stat-reloader 부모 감시 프로세스를 꺼 8GB RAM PC에서 파이썬 상주 메모리를 줄인다.
const LOW_MEM = args.includes("--low-mem");
const TIMEOUT_MS = (Number((args.find((a) => a.startsWith("--timeout=")) || "").split("=")[1]) || 120) * 1000;

const HOST = "127.0.0.1";
const portOption = (name, fallback) => {
  const value = option(name);
  if (value === undefined) return fallback;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`--${name}는 1~65535 사이의 숫자여야 합니다.`);
  return port;
};
const FRONT_PORT = portOption("front-port", 5173);
const API_PORT = portOption("api-port", 8000);
const FRONT_URL = `http://${HOST}:${FRONT_PORT}${process.env.VITE_BASE_PATH || "/Solar-Atlas/"}`;
const API_URL = `http://${HOST}:${API_PORT}`;

const useColor = process.stdout.isTTY;
const paint = (code, text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);
const COLORS = { backend: 36, frontend: 32 };

const python = path.join(ROOT, "venv", ...(IS_WIN ? ["Scripts", "python.exe"] : ["bin", "python"]));
const frontend = path.join(ROOT, "frontend");
const envFile = path.join(ROOT, ".env");
const universeIndex = "backend/chroma_db_universe_openai_v1";
const geminiIndex = "backend/chroma_db_gemini";
const legacyIndex = "backend/chroma_db";
const universeCache = "crawling/data/universe_v1";
const snapshotPaths = [universeIndex, geminiIndex, universeCache];
const backendEnvironment = {};
const npm = IS_WIN ? "npm.cmd" : "npm";
const npmCli = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
const services = [
  {
    name: "backend",
    label: "Django 백엔드",
    port: API_PORT,
    url: `${API_URL}/api/health/`,
    cwd: path.join(ROOT, "backend"),
    cmd: python,
    args: ["manage.py", "runserver", ...(LOW_MEM ? ["--noreload"] : []), `${HOST}:${API_PORT}`],
  },
  {
    name: "frontend",
    label: "프론트엔드",
    port: FRONT_PORT,
    url: FRONT_URL,
    cwd: frontend,
    cmd: npm,
    args: ["run", "dev", "--", "--host", HOST, "--port", String(FRONT_PORT), "--strictPort"],
    // 프론트가 바꾼 포트의 백엔드를 부르게 한다.
    // Constellation은 기본으로 배포 서버의 글과 계정을 쓴다(frontend/communityProxy.js).
    env: { VITE_API_BASE_URL: API_URL, ...(args.includes("--local-community") ? { VITE_COMMUNITY_API_URL: "local" } : {}) },
  },
];

const children = [];
let setupChild;
const tails = new Map(); // 서비스별 마지막 출력(실패 원인 표시용)
let shuttingDown = false;

function log(text) {
  console.log(paint(1, `[dev] ${text}`));
}

function copySnapshotData(source, destination) {
  cpSync(source, destination, {
    recursive: true,
    filter(file) {
      if (lstatSync(file).isSymbolicLink()) throw new Error(`스냅샷에 심볼릭 링크를 사용할 수 없습니다 (${file})`);
      return !/^\.env(?:\.|$)/.test(path.basename(file));
    },
  });
}

function exportSnapshot(directory) {
  const destination = path.resolve(directory);
  const insideCheckout = path.relative(ROOT, destination);
  if (!insideCheckout || (!insideCheckout.startsWith("..") && !path.isAbsolute(insideCheckout))) {
    throw new Error("스냅샷을 저장소 바깥의 새 폴더에 내보내세요.");
  }
  const available = snapshotPaths.filter(name => existsSync(path.join(ROOT, name)));
  if (!available.length) throw new Error("내보낼 로컬 RAG 데이터가 없습니다.");
  const stage = mkdtempSync(path.join(path.dirname(destination), ".solar-atlas-snapshot-"));
  try {
    if (existsSync(destination)) throw new Error("스냅샷 대상 폴더가 이미 있습니다.");
    for (const name of available) {
      const output = path.join(stage, name);
      mkdirSync(path.dirname(output), { recursive: true });
      copySnapshotData(path.join(ROOT, name), output);
    }
    writeFileSync(path.join(stage, "solar-atlas-snapshot.json"), JSON.stringify({
      version: 1, node: process.version, paths: available,
    }, null, 2) + "\n");
    renameSync(stage, destination);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  log(`RAG 스냅샷 저장 완료 (${available.length}개 폴더): ${destination}`);
}

function restoreSnapshot(directory) {
  const source = path.resolve(directory);
  const manifest = JSON.parse(readFileSync(path.join(source, "solar-atlas-snapshot.json"), "utf8"));
  if (manifest.version !== 1 || !Array.isArray(manifest.paths) ||
      !manifest.paths.length || manifest.paths.some(name => !snapshotPaths.includes(name))) {
    throw new Error("지원하지 않는 Solar Atlas 스냅샷입니다.");
  }
  if (manifest.node && manifest.node !== process.version) {
    log(`스냅샷 생성 환경 Node.js ${manifest.node}, 현재 ${process.version}`);
  }
  for (const name of manifest.paths) {
    if (!lstatSync(path.join(source, name)).isDirectory()) throw new Error(`스냅샷 폴더가 유효하지 않습니다 (${name})`);
  }
  for (const name of manifest.paths) {
    const destination = path.join(ROOT, name);
    if (existsSync(destination)) continue;
    mkdirSync(path.dirname(destination), { recursive: true });
    const stage = mkdtempSync(path.join(path.dirname(destination), ".solar-atlas-restore-"));
    try {
      const payload = path.join(stage, "data");
      copySnapshotData(path.join(source, name), payload);
      if (existsSync(destination)) throw new Error(`복원하는 동안 대상 폴더가 생성되었습니다 (${name})`);
      renameSync(payload, destination);
      log(`RAG 데이터 복원: ${name}`);
    } finally {
      rmSync(stage, { recursive: true, force: true });
    }
  }
}

// 색인이 하나도 없으면 비공개 저장소(R2 등, deploy/data-manifest.json에 적힌 버전)에서 backend/chroma_db를 받는다.
// 접속 정보는 .env의 DATA_S3_* 네 개. SOLAR_ATLAS_DATA_SOURCE에 폴더를 주면 R2 대신 그 폴더(deploy_data upload --source로 만든 것)에서 받는다.
// 설정창에서 입력하면 백엔드가 이 키들을 .env에 채운다(config/env_file.py).
const ENV_KEYS = ["GMS_KEY", "JEV_KEY", "GOOGLE_MAPS_API_KEY", "OPENAI_EMBEDDING_KEY"];
// 검색 색인(약 370MB)을 받는 비공개 저장소 접속 정보. 없으면 아틀라스 챗봇이 동작하지 않는다(503 index_unavailable).
const S3_KEYS = ["DATA_S3_ENDPOINT", "DATA_S3_BUCKET", "DATA_S3_ACCESS_KEY_ID", "DATA_S3_SECRET_ACCESS_KEY"];
// 프런트 키. Vite가 루트 .env를 직접 읽는다(vite.config.js의 envDir).
const FRONT_KEYS = ["VITE_GOOGLE_MAPS_JS_KEY", "VITE_GOOGLE_MAPS_EMBED_KEY", "VITE_GOOGLE_MAPS_MAP_ID"];
// 개발 서버에서는 운영(Railway) 전용 값을 쓰지 않는다. 운영 값이 채워진 .env를 그대로 써도
// 로컬 SQLite·로컬 데이터 폴더·DEBUG·localhost 호스트·http 쿠키로 돈다(빈 값이면 settings.py가 개발 기본값을 쓴다).
const DEV_OVERRIDES = {
  DATABASE_URL: "", SOLAR_DATA_DIR: "", DJANGO_DEBUG: "1", DJANGO_ALLOWED_HOSTS: "", DJANGO_CORS_ORIGINS: "",
  DJANGO_COOKIE_SAMESITE: "", DJANGO_NUM_PROXIES: "",
};

// .env가 없으면 만들고, 위 키 중 없는 이름만 빈 값으로 붙인다. 이미 있는 줄과 값은 건드리지 않는다.
function ensureEnvFile() {
  const created = !existsSync(envFile);
  const text = created ? "" : readFileSync(envFile, "utf8");
  const present = new Set(Object.keys(parseEnv(text)));
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (match) present.add(match[1]);
  }
  const missing = [...ENV_KEYS, ...S3_KEYS, ...FRONT_KEYS].filter(name => !present.has(name));
  if (!missing.length) return;
  const prefix = text && !text.endsWith("\n") ? "\n" : "";
  writeFileSync(envFile, text + prefix + missing.map(name => `${name}=`).join("\n") + "\n", "utf8");
  log(created ? `.env를 만들었습니다 (${missing.join(", ")})` : `.env에 키 이름을 추가했습니다 (${missing.join(", ")})`);
}

// 개발 서버에 운영 전용 값이 쓰이지 않게 한다.
function applyLocalEnv(localEnv) {
  const overridden = Object.keys(DEV_OVERRIDES).filter(name => (process.env[name] ?? localEnv[name]) && (process.env[name] ?? localEnv[name]) !== DEV_OVERRIDES[name]);
  Object.assign(backendEnvironment, DEV_OVERRIDES);
  if (overridden.length) log(`.env의 운영용 설정(${overridden.join(", ")})은 개발 서버에서 쓰지 않습니다.`);
}

async function fetchRagIndex(localEnv) {
  const setting = name => process.env[name] || localEnv[name];
  const hasDatabase = directory => existsSync(path.join(ROOT, directory, "chroma.sqlite3"));
  if (setting("RAG_UNIVERSE_INDEX_DIR") || [universeIndex, geminiIndex, legacyIndex].some(hasDatabase)) return;
  const manifestPath = path.join(ROOT, "deploy", "data-manifest.json");
  let manifest;
  try { manifest = JSON.parse(readFileSync(manifestPath, "utf8")); } catch { manifest = null; }
  if (!manifest?.items?.chroma_db) {
    log("RAG: 색인이 없고 deploy/data-manifest.json에 chroma_db가 없습니다. 원래 컴퓨터에서 deploy_data upload를 실행하세요.");
    return;
  }
  const source = setting("SOLAR_ATLAS_DATA_SOURCE");
  const missing = S3_KEYS.filter(name => !setting(name));
  if (!source && missing.length) {
    console.warn(paint(33, `[dev] RAG 색인이 없고 .env에 ${missing.join(", ")} 값이 비어 있어 받지 못했습니다. 값을 채우고 다시 실행하세요.`));
    return;
  }
  if (!source && spawnSync(python, ["-c", "import boto3"], { stdio: "ignore" }).status !== 0) {
    await runSetup("저장소 접속 도구 설치 (boto3)", python, ["-m", "pip", "install", "boto3>=1.35,<2"]);
  }
  const megabytes = Math.round((manifest.items.chroma_db.bytes || 0) / 1048576);
  try {
    await runSetup(`RAG 색인 받기 (${megabytes}MB, ${source ? "로컬 폴더" : "저장소"})`, python,
      ["manage.py", "deploy_data", "fetch", "--only", "chroma_db", "--data-dir", path.join(ROOT, "backend"),
        ...(source ? ["--source", path.resolve(ROOT, source)] : [])], path.join(ROOT, "backend"));
  } catch (error) {
    // 색인 없이도 나머지 기능은 돌아가므로 서버는 계속 띄운다.
    console.warn(paint(33, `[dev] RAG 색인을 받지 못했습니다: ${error.message}`));
  }
}

function prepareRag(localEnv) {
  const indexOverride = process.env.RAG_UNIVERSE_INDEX_DIR || localEnv.RAG_UNIVERSE_INDEX_DIR;
  const hasDatabase = (directory) => existsSync(path.join(directory, "chroma.sqlite3"));
  if (indexOverride) {
    const directory = path.resolve(ROOT, indexOverride);
    if (!hasDatabase(directory)) throw new Error("RAG_UNIVERSE_INDEX_DIR에 ChromaDB가 없습니다.");
    backendEnvironment.RAG_UNIVERSE_INDEX_DIR = directory;
    log("RAG: 설정한 OpenAI 색인 사용");
  } else if (hasDatabase(path.join(ROOT, universeIndex)) && existsSync(path.join(ROOT, universeIndex, "ready.json"))) {
    log("RAG: 활성화된 확장 OpenAI 색인 사용");
  } else if (hasDatabase(path.join(ROOT, geminiIndex))) {
    log("RAG: 로컬 Gemini 색인 사용");
  } else if (hasDatabase(path.join(ROOT, legacyIndex))) {
    backendEnvironment.RAG_UNIVERSE_INDEX_DIR = path.join(ROOT, legacyIndex);
    log("RAG: 기본 OpenAI 색인(backend/chroma_db) 사용");
  } else {
    console.warn(paint(33, "[dev] RAG: 사용 가능한 색인이 없습니다. 아틀라스 챗봇은 '검색 저장소를 열 수 없습니다'(503)로 실패합니다.\n" +
      "      .env에 DATA_S3_* 값을 채우고 다시 실행하면 색인을 자동으로 받습니다. 나머지 기능은 그대로 쓸 수 있습니다."));
  }
  if (hasDatabase(path.join(ROOT, universeIndex)) && !existsSync(path.join(ROOT, universeIndex, "ready.json"))) {
    log("RAG: 확장 색인에 활성화 기록이 없습니다. 기존 검증 절차를 마치면 사용할 수 있습니다.");
  }
}

function runSetup(label, command, args, cwd = ROOT) {
  log(label);
  if (IS_WIN && command === npm && existsSync(npmCli)) {
    command = process.execPath;
    args = [npmCli, ...args];
  }
  const viaShell = IS_WIN && command === npm;
  return new Promise((resolve, reject) => {
    const child = spawn(viaShell ? [command, ...args].join(" ") : command, viaShell ? [] : args, {
      cwd,
      // migrate·seed도 개발용 값(DEV_OVERRIDES)으로 돌려 운영 DB를 건드리지 않게 한다.
      env: { ...process.env, ...backendEnvironment },
      stdio: ["ignore", "pipe", "pipe"],
      shell: viaShell,
      detached: !IS_WIN,
      windowsHide: true,
    });
    child.stdout.pipe(process.stdout, { end: false });
    child.stderr.pipe(process.stderr, { end: false });
    setupChild = child;
    child.once("error", reject);
    child.once("close", (code, signal) => {
      setupChild = undefined;
      if (code === 0 && !shuttingDown) resolve();
      else reject(new Error(`${label} 실패 (${signal ?? code})`));
    });
  });
}

async function installWhenChanged(marker, inputs, runtime, isInstalled, install) {
  const hash = createHash("sha256").update(runtime);
  for (const input of inputs) {
    hash.update(input).update("\0").update(readFileSync(input));
  }
  const fingerprint = hash.digest("hex");
  if (existsSync(marker) && readFileSync(marker, "utf8") === fingerprint && isInstalled()) return;
  // A failed or interrupted reinstall must not leave an old success marker.
  rmSync(marker, { force: true });
  await install();
  if (!isInstalled()) throw new Error("설치를 마쳤지만 의존성을 불러오지 못했습니다. 설치 출력을 확인하세요.");
  writeFileSync(marker, fingerprint);
}

async function prepareDependencies() {
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 12)) throw new Error("Node.js 22.12 이상이 필요합니다.");
  // 지원 범위: 3.11 ~ 3.14. 3.15는 chromadb가 쓰는 onnxruntime 설치 파일(휠)이 없어 pip 설치가 실패한다
  const pythonVersionArgs = ["-c",
    "import sys; print(sys.version); sys.exit(not ((3, 11) <= sys.version_info[:2] <= (3, 14)))"];
  let version = spawnSync(python, pythonVersionArgs, { encoding: "utf8" });
  if (version.status !== 0) {
    // Windows의 py 런처는 버전을 골라 실행할 수 있으므로 새 버전부터 차례로 시도한다
    const pinned = ["3.14", "3.13", "3.12", "3.11"];
    const launchers = IS_WIN
      ? [...pinned.map(v => ["py", `-${v}`]), ...pinned.map(v => [`python${v}`]), ["python"], ["python3"]]
      : [...pinned.map(v => [`python${v}`]), ["python3"], ["python"]];
    const selected = launchers.find(([command, ...prefix]) => spawnSync(
      command, [...prefix, ...pythonVersionArgs], { stdio: "ignore", timeout: 10000, windowsHide: true },
    ).status === 0);
    if (!selected) throw new Error("Python 3.11 ~ 3.14를 설치하고 실행 명령을 PATH에 추가하세요. (3.15 이상은 아직 의존성 설치가 되지 않습니다)");
    const [launcher, ...prefix] = selected;
    // 기존 venv가 지원하지 않는 버전(예: 3.15)이면 --upgrade로는 버전이 바뀌지 않으므로 비우고 다시 만든다
    const venvArgs = existsSync(python) ? ["--clear"] : [];
    if (venvArgs.length) log("기존 venv의 Python 버전을 지원하지 않아 다시 만듭니다.");
    await runSetup(`Python 가상환경 준비 (venv, ${[launcher, ...prefix].join(" ")})`, launcher, [...prefix, "-m", "venv", ...venvArgs, "venv"]);
    version = spawnSync(python, pythonVersionArgs, { encoding: "utf8" });
  }
  if (version.status !== 0) throw new Error("venv에 Python 3.11 ~ 3.14가 필요합니다.");
  const requirements = [
    path.join(ROOT, "requirements.txt"),
  ].filter(existsSync);
  if (spawnSync(python, ["-m", "pip", "--version"], { stdio: "ignore" }).status !== 0) {
    await runSetup("Python 패키지 설치 도구 복구 (ensurepip)", python, ["-m", "ensurepip", "--upgrade"]);
  }
  await installWhenChanged(path.join(ROOT, "venv", ".solar-dependencies"), requirements, version.stdout,
    () => spawnSync(python, ["-c",
      "import chromadb, django, dotenv, langchain_openai, langgraph, pydantic, rest_framework",
    ], { stdio: "ignore" }).status === 0,
    () => runSetup("Python 의존성 설치 (pip install -r requirements.txt)", python,
      ["-m", "pip", "install", ...requirements.flatMap((file) => ["-r", file])]));
  await installWhenChanged(
    path.join(frontend, "node_modules", ".solar-dependencies"),
    ["package.json", "package-lock.json", ".npmrc"].map((file) => path.join(frontend, file)).filter(existsSync),
    process.version,
    () => existsSync(path.join(frontend, "node_modules", ".bin", IS_WIN ? "vite.cmd" : "vite")) &&
      spawnSync(process.execPath, ["--input-type=module", "-e",
        'await Promise.all(["vite", "@vitejs/plugin-vue", "vue", "three", "three-stdlib", "astronomy-engine", "postprocessing"].map(name => import(name)))',
      ], { cwd: frontend, stdio: "ignore" }).status === 0,
    () => runSetup("프론트엔드 의존성 설치 (npm ci)", npm, ["ci"], frontend),
  );
  await runSetup("데이터베이스 준비 (migrate: 아틀라스·커뮤니티·플래너)", python, ["manage.py", "migrate", "--noinput"], path.join(ROOT, "backend"));
  await runSetup("천체 카탈로그 준비", python, ["manage.py", "seed_atlas"], path.join(ROOT, "backend"));
  await runSetup("크로니클 카탈로그 준비", python, ["manage.py", "seed_chronicle", "--node", process.execPath], path.join(ROOT, "backend"));
}

function pipeLines(service, stream, target) {
  let buffer = "";
  stream.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      const tail = tails.get(service.name);
      tail.push(line);
      if (tail.length > 15) tail.shift();
      target.write(`${paint(COLORS[service.name], `[${service.name}]`)} ${line}\n`);
    }
  });
}

function killTree(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  try {
    if (IS_WIN) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-child.pid, "SIGTERM");
  } catch {
    /* 이미 종료됨 */
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  log("서버를 종료합니다...");
  killTree(setupChild);
  for (const child of children) killTree(child);
  setTimeout(() => process.exit(code), 300);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

async function isUp(url, requireSuccess = true) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return !requireSuccess || response.ok;
  } catch {
    return false;
  }
}

function fail(service, reason) {
  if (shuttingDown) return;
  console.error(paint(31, `\n[dev] ${service.label}(${service.port}) 실패: ${reason}`));
  const tail = tails.get(service.name) || [];
  if (tail.length) {
    console.error(paint(31, "[dev] 마지막 출력:"));
    for (const line of tail) console.error(`  ${line}`);
  }
  shutdown(1);
}

function start(service) {
  tails.set(service.name, []);
  // Windows의 npm.cmd는 셸을 거쳐야 하므로 한 줄 명령으로 넘긴다(인자 배열 + shell 조합은 Node가 경고한다).
  const viaShell = IS_WIN && service.cmd.endsWith(".cmd");
  const child = spawn(viaShell ? [service.cmd, ...service.args].join(" ") : service.cmd, viaShell ? [] : service.args, {
    cwd: service.cwd,
    env: {
      ...process.env, ...(service.name === "backend" ? backendEnvironment : {}), ...service.env,
      PYTHONUNBUFFERED: "1", PYTHONIOENCODING: "utf-8", FORCE_COLOR: "0",
    },
    stdio: ["ignore", "pipe", "pipe"],
    shell: viaShell,
    detached: !IS_WIN, // POSIX에서 프로세스 그룹으로 묶어 한 번에 종료
    windowsHide: true,
  });
  children.push(child);
  child.service = service;
  pipeLines(service, child.stdout, process.stdout);
  pipeLines(service, child.stderr, process.stderr);
  child.on("error", (error) => fail(service, `실행하지 못했습니다 (${error.message})`));
  child.on("exit", (code, signal) => {
    if (shuttingDown) return;
    fail(service, `프로세스가 종료되었습니다 (code=${code ?? signal})`);
  });
  return child;
}

async function waitUntilUp(service, child) {
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (shuttingDown) return false;
    if (child.exitCode !== null) return false; // exit 핸들러가 원인을 출력한다
    if (await isUp(service.url)) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  fail(service, `${TIMEOUT_MS / 1000}초 안에 응답하지 않았습니다 (${service.url})`);
  return false;
}

function openBrowser(url) {
  const [cmd, cmdArgs] = IS_WIN
    ? ["cmd", ["/c", "start", "", url]]
    : process.platform === "darwin"
      ? ["open", [url]]
      : ["xdg-open", [url]];
  const opener = spawn(cmd, cmdArgs, { stdio: "ignore", detached: true, windowsHide: true });
  opener.once("error", () => log(`브라우저에서 직접 열어주세요. ${url}`));
  opener.unref();
}

async function main() {
  const exportDirectory = option("export-snapshot");
  if (exportDirectory) {
    exportSnapshot(exportDirectory);
    return;
  }
  // 서버를 띄울 때만 포트를 미리 확인한다(긴 준비 과정을 마친 뒤에야 실패하지 않도록).
  // --setup-only는 서버를 띄우지 않으므로 다른 서버가 떠 있어도 준비를 진행한다.
  if (!args.includes("--setup-only")) {
    for (const service of services) {
      if (await isUp(service.url, false)) {
        fail(service, `포트 ${service.port}에서 이미 다른 서버가 응답하고 있습니다. 먼저 종료한 뒤 다시 실행하세요.`);
        return;
      }
    }
  }
  ensureEnvFile();
  const localEnv = parseEnv(readFileSync(envFile, "utf8"));
  applyLocalEnv(localEnv);
  const emptyKeys = ENV_KEYS.filter(name => !(process.env[name] ?? localEnv[name]));
  if (emptyKeys.length) {
    console.warn(paint(33, `[dev] .env에 값이 비어 있는 키: ${emptyKeys.join(", ")}. 앱 설정 → 서비스 연결에서 입력하면 .env에 기록됩니다.`));
  }
  const snapshot = option("snapshot") ?? process.env.SOLAR_ATLAS_DEV_SNAPSHOT ?? localEnv.SOLAR_ATLAS_DEV_SNAPSHOT;
  if (snapshot) restoreSnapshot(snapshot);
  await prepareDependencies();
  await fetchRagIndex(localEnv);
  prepareRag(localEnv);
  if (args.includes("--setup-only")) {
    log("개발 환경 준비 완료");
    return;
  }

  for (const service of services) {
    if (await isUp(service.url, false)) {
      fail(service, `포트 ${service.port}에서 이미 다른 서버가 응답하고 있습니다. 먼저 종료한 뒤 다시 실행하세요.`);
      return;
    }
    log(`${service.label} 시작 (포트 ${service.port})`);
    const child = start(service);
    if (!(await waitUntilUp(service, child))) return;
    log(`${service.label} 준비 완료 -> ${service.url}`);
  }

  log(`모든 서버가 떴습니다. 종료하려면 Ctrl+C. 주소: ${FRONT_URL}`);
  if (OPEN_BROWSER) openBrowser(FRONT_URL);
}

main().catch((error) => {
  if (shuttingDown) return;
  console.error(error);
  shutdown(1);
});
