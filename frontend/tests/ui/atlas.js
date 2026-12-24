import { createApp, h } from "vue";
import ChatDock from "../../src/components/ChatDock.vue";
import { focusBody, store } from "../../src/data/store";

createApp({
  render: () => [
    h("select", {
      "aria-label": "검증용 관찰 천체", value: store.userSettings.focusedBody,
      onChange: event => focusBody(event.target.value),
    }, ["Earth", "Jupiter", "Mars"].map(name => h("option", { value: name }, name))),
    h(ChatDock),
  ],
}).mount("#app");
