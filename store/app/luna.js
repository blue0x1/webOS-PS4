/* Small helper for webOS system services (Luna). */
var Luna = (function () {
  var live = {};   // keeps subscriptions alive until they finish
  var next = 1;

  function call(uri, params, onReply, keepOpen) {
    if (typeof PalmServiceBridge === 'undefined') {
      setTimeout(function () { onReply && onReply({ returnValue: false, errorText: 'Not running on webOS' }); });
      return { cancel: function () {} };
    }
    var id = next++;
    var bridge = new PalmServiceBridge();
    live[id] = bridge;
    bridge.onservicecallback = function (text) {
      var reply;
      try { reply = JSON.parse(text); } catch (e) { reply = { returnValue: false, errorText: 'Bad reply' }; }
      if (!keepOpen && reply.subscribed !== true) delete live[id];
      onReply && onReply(reply);
    };
    bridge.call(uri, JSON.stringify(params || {}));
    return { cancel: function () { try { bridge.cancel(); } catch (e) {} delete live[id]; } };
  }

  function once(uri, params) {
    return new Promise(function (resolve, reject) {
      call(uri, params, function (r) { r.returnValue === false ? reject(r) : resolve(r); });
    });
  }

  return { call: call, once: once };
})();
