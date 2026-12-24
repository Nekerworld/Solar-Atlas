export const validChatItemId = id => typeof id === "string" && id.length <= 200 &&
  /^(?:Q[1-9][0-9]*|(?:sol|system|star|cluster|nebula|galaxy|arm|black-hole|space|surface-place|con|concept|mission):[^\x00-\x1f\x7f<>]+)$/.test(id);
