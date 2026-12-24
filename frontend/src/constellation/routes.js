// Constellation 페이지 주소. 3D 앱 라우터(src/router.js)와 단독 페이지(main.js)가 함께 쓴다.
export const constellationRoutes = [
  {
    path: "/constellation",
    component: () => import("./ConstellationLayout.vue"),
    meta: { page: "constellation" },
    children: [
      { path: "", name: "feed", component: () => import("./views/FeedView.vue") },
      { path: "explore", name: "explore", component: () => import("./views/ExploreView.vue") },
      { path: "p/:id(\\d+)", name: "post", component: () => import("./views/PostView.vue"), props: true },
      { path: "me", name: "profile", component: () => import("./views/ProfileView.vue") },
      { path: "u/:username", name: "user", component: () => import("./views/ProfileView.vue"), props: true },
      { path: "o/:objectId(.*)", name: "object", component: () => import("./views/ObjectView.vue"), props: true },
      { path: "events", name: "events", component: () => import("./views/EventView.vue") },
      { path: "events/:key", name: "event", component: () => import("./views/EventView.vue"), props: route => ({ eventKey: route.params.key }) },
      { path: "activity", name: "notifications", component: () => import("./views/NotificationsView.vue") },
      { path: "challenge", name: "challenge", component: () => import("./views/ChallengeView.vue") },
      { path: "share", name: "share-record", component: () => import("./views/ShareRecordView.vue") },
      { path: "new", name: "create", component: () => import("./views/CreateView.vue") },
      { path: "upload", name: "upload", component: () => import("./views/UploadPhotoView.vue") },
      { path: "search", name: "search", component: () => import("./views/SearchView.vue") },
      { path: "login", name: "login", component: () => import("./views/LoginView.vue") },
      { path: ":rest(.*)*", redirect: { name: "feed" } },
    ],
  },
];
