// 브라우저 기본 confirm() 대신 앱 디자인에 맞춘 확인 창. 쉬운 말 + 무엇이 일어나는지 + 주·보조 버튼을 분명히 나눈다.
// await askConfirm({ title, message, confirm: "삭제", danger: true }) → true/false
export function askConfirm({ title, message = "", confirm = "확인", cancel = "취소", danger = false }) {
  return new Promise(resolve => {
    const dialog = document.createElement("dialog");
    dialog.className = "atlas-confirm";
    dialog.innerHTML = `<form method="dialog"><h2></h2><p></p><div class="atlas-confirm-actions">
      <button value="cancel" type="submit"></button><button value="ok" type="submit" class="primary"></button></div></form>`;
    dialog.querySelector("h2").textContent = title;
    dialog.querySelector("p").textContent = message;
    const [no, yes] = dialog.querySelectorAll("button");
    no.textContent = cancel;
    yes.textContent = confirm;
    if (danger) yes.classList.add("danger");
    dialog.addEventListener("close", () => { resolve(dialog.returnValue === "ok"); dialog.remove(); });
    // Esc 등 앱 단축키가 뒤로 새지 않게 한다
    dialog.addEventListener("keydown", event => event.stopPropagation());
    document.body.append(dialog);
    dialog.showModal();
    yes.focus();
  });
}
