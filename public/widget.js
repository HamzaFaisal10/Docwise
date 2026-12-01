/* Docwise patient chat. Add to any page:
   <script src="https://YOUR-DOCWISE-URL/widget.js" data-key="wk_..." data-color="#0B4F4A" async></script> */
(function () {
  var s = document.currentScript;
  if (!s) return;
  var key = s.getAttribute("data-key");
  var color = s.getAttribute("data-color") || "#102A43";
  var origin = new URL(s.src).origin;
  var open = false;
  var frame = document.createElement("iframe");
  frame.src = origin + "/widget/" + encodeURIComponent(key);
  frame.title = "Chat with the clinic";
  frame.style.cssText =
    "position:fixed;right:24px;bottom:96px;width:390px;max-width:calc(100vw - 32px);height:640px;max-height:calc(100vh - 120px);border:0;border-radius:18px;box-shadow:0 24px 60px -20px rgba(16,42,67,.5);z-index:2147483646;display:none;background:#fff";
  var btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-label", "Open chat");
  btn.style.cssText =
    "position:fixed;right:24px;bottom:24px;width:60px;height:60px;border-radius:50%;border:0;cursor:pointer;z-index:2147483647;display:flex;align-items:center;justify-content:center;box-shadow:0 14px 30px -10px rgba(16,42,67,.6);background:" + color;
  btn.innerHTML =
    '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
  btn.onclick = function () {
    open = !open;
    frame.style.display = open ? "block" : "none";
    btn.setAttribute("aria-label", open ? "Close chat" : "Open chat");
  };
  document.body.appendChild(frame);
  document.body.appendChild(btn);
})();
