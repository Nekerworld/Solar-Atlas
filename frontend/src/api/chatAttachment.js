// 질문에 붙는 첨부(장면·게시물 맥락). 서버에는 한 문자열로 보내고, 화면에서는 다시 카드와 질문으로 나눠 보여 준다.
// 형식: "〔제목〕 맥락 문장\n\n실제 질문"  (저장된 대화를 다시 불러와도 같은 모양으로 복원된다)
const PATTERN = /^〔([^〕\n]{1,80})〕 ([\s\S]*?)\n\n([\s\S]+)$/;

export function composeQuestion(attachment, question) {
  if (!attachment) return question;
  return `〔${attachment.title}〕 ${attachment.text}\n\n${question}`;
}

export function parseQuestion(text) {
  const match = PATTERN.exec(String(text ?? ""));
  return match ? { attachment: { title: match[1], text: match[2].trim() }, question: match[3].trim() } : { attachment: null, question: text };
}

// 받침 유무로 조사를 고른다: josa("목성", "은", "는")
export function josa(word, withFinal, withoutFinal) {
  const code = String(word).charCodeAt(String(word).length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 ? withFinal : withoutFinal;
}
