# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: frontendOnly.spec.js >> static deployment loads without backend or Atlas
- Location: tests\deployment\frontendOnly.spec.js:3:1

# Error details

```
Error: expect(locator).toHaveCount(expected) failed

Locator:  locator('.loading-screen')
Expected: 0
Received: 1
Timeout:  90000ms

Call log:
  - Expect "toHaveCount" locator('.loading-screen') with timeout 90000ms
  - waiting for locator('.loading-screen')
    177 × locator resolved to 1 element
        - unexpected value "1"

```

# Page snapshot

```yaml
- region "Solar Atlas 준비 중" [ref=e1]:
  - generic [ref=e2]:
    - heading "SOLAR ATLAS" [level=1] [ref=e10]
    - paragraph [ref=e11]: 우주 탐사를 준비하고 있어요
    - alert [ref=e12]:
      - paragraph [ref=e13]: 탐사를 준비하지 못했어요.연결 상태를 확인하고 다시 시도해주세요.
      - button "다시 시도" [ref=e14] [cursor=pointer]
  - generic [aria-hidden] [ref=e15]: A LITTLE CLOSER TO THE UNIVERSE
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | test("static deployment loads without backend or Atlas", async ({ page }) => {
  4  |   const apiRequests = [], failures = [], errors = [];
  5  |   page.on("request", request => {
  6  |     if (new URL(request.url()).pathname.startsWith("/api/") || request.url().includes(":8000"))
  7  |       apiRequests.push(request.url());
  8  |   });
  9  |   page.on("response", response => { if (response.url().startsWith("http://127.0.0.1:4173/") && response.status() >= 400) failures.push(response.url()); });
  10 |   page.on("requestfailed", request => {
  11 |     if (request.url().startsWith("http://127.0.0.1:4173/")) failures.push(request.url());
  12 |   });
  13 |   page.on("pageerror", error => errors.push(error.message));
  14 |   await page.route("**/api/**", route => route.abort());
  15 |   await page.goto("/Solar-Atlas/");
> 16 |   await expect(page.locator(".loading-screen")).toHaveCount(0, { timeout: 90000 });
     |                                                 ^ Error: expect(locator).toHaveCount(expected) failed
  17 |   await expect(page.locator(".application-shell")).not.toHaveAttribute("inert");
  18 |   await expect(page.locator(".solar-viewport canvas")).toBeVisible();
  19 |   await expect(page.locator(".chat-dock")).toHaveCount(0);
  20 |   await page.locator('button[aria-controls="body-group-planet"]').click();
  21 |   await page.getByRole("button", { name: "지구로 이동", exact: true }).click();
  22 |   await expect(page.locator(".body-current")).toContainText("지구");
  23 |   await page.getByRole("button", { name: "프로젝트 정보 및 출처 열기" }).click();
  24 |   const credits = page.getByRole("link", { name: "자연 천체 모델 · 표면 표현" });
  25 |   await expect(credits).toHaveAttribute("href", "/Solar-Atlas/assets/models/natural/CREDITS.html");
  26 |   expect((await page.request.get(await credits.getAttribute("href"))).ok()).toBe(true);
  27 |   expect(apiRequests).toEqual([]);
  28 |   expect(failures).toEqual([]);
  29 |   expect(errors).toEqual([]);
  30 | });
  31 | 
```