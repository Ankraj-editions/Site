const KEY = "b38a36cc1c7632cc4912d415db31454f";
const HOST = "ankrajlamaison.com";
const URLS = [
  "https://ankrajlamaison.com/",
  "https://ankrajlamaison.com/je-grandis",
  "https://ankrajlamaison.com/notre-mission",
  "https://ankrajlamaison.com/livraison",
  "https://ankrajlamaison.com/contact"
];
module.exports = {
  onSuccess: async ({ utils }) => {
    try {
      const res = await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host: HOST,
          key: KEY,
          keyLocation: "https://" + HOST + "/" + KEY + ".txt",
          urlList: URLS
        })
      });
      console.log("IndexNow ping:", res.status);
    } catch (e) {
      console.log("IndexNow ping failed (non-blocking):", e.message);
    }
  }
};
