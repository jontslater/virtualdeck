/* VirtualDeck StreamElements custom widget compatibility shim (browser only). */
(function () {
  'use strict';

  var widgetFieldData = {};
  var reconnectTimer = null;

  function wsUrl() {
    var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    var widgetQs = window.__VD_SE_WIDGET_ID
      ? '&widget=' + encodeURIComponent(window.__VD_SE_WIDGET_ID)
      : '';
    return proto + '//' + location.host + '?overlay=se-widget' + widgetQs;
  }

  function dispatchSeEvent(name, detail) {
    try {
      window.dispatchEvent(new CustomEvent(name, { detail: detail }));
    } catch (e) {
      var evt = document.createEvent('CustomEvent');
      evt.initCustomEvent(name, false, false, detail);
      window.dispatchEvent(evt);
    }
  }

  window.SE_API = window.SE_API || {};
  window.SE_API.store = {
    get: function (key) {
      return new Promise(function (resolve) {
        try {
          var xhr = new XMLHttpRequest();
          xhr.open('GET', '/api/se-widget/store/' + encodeURIComponent(key), true);
          xhr.onload = function () {
            try {
              resolve(JSON.parse(xhr.responseText).value);
            } catch (err) {
              resolve(null);
            }
          };
          xhr.onerror = function () {
            resolve(null);
          };
          xhr.send();
        } catch (e) {
          resolve(null);
        }
      });
    },
    set: function (key, value) {
      return new Promise(function (resolve) {
        try {
          var xhr = new XMLHttpRequest();
          xhr.open('POST', '/api/se-widget/store/' + encodeURIComponent(key), true);
          xhr.setRequestHeader('Content-Type', 'application/json');
          xhr.onload = function () {
            resolve();
          };
          xhr.onerror = function () {
            resolve();
          };
          xhr.send(JSON.stringify({ value: value }));
        } catch (e) {
          resolve();
        }
      });
    },
  };

  window.SE_API.setField = function (key, value) {
    widgetFieldData[key] = value;
  };

  window.SE_API.sanitize = function (message) {
    return message == null ? '' : String(message);
  };

  window.SE_API.cheerFilter = function (message) {
    return message == null ? '' : String(message);
  };

  var ws = null;

  function connect() {
    try {
      ws = new WebSocket(wsUrl());
      ws.onopen = function () {
        ws.send(JSON.stringify({ type: 'seWidgetHello', widgetId: window.__VD_SE_WIDGET_ID || '' }));
      };
      ws.onmessage = function (ev) {
        try {
          var msg = JSON.parse(ev.data);
          if (msg.type === 'seWidgetLoad' && msg.detail) {
            widgetFieldData = msg.detail.fieldData || {};
            if (msg.kvStore) window.__VD_SE_KV = msg.kvStore;
            dispatchSeEvent('onWidgetLoad', msg.detail);
          }
          if (msg.type === 'seWidgetSessionUpdate' && msg.detail) {
            dispatchSeEvent('onSessionUpdate', msg.detail);
          }
          if (msg.type === 'seWidgetEvent' && msg.detail) {
            dispatchSeEvent('onEventReceived', msg.detail);
          }
          if (msg.type === 'seWidgetInit') {
            if (msg.load) {
              widgetFieldData = msg.load.fieldData || {};
              dispatchSeEvent('onWidgetLoad', msg.load);
            }
            if (msg.kvStore) window.__VD_SE_KV = msg.kvStore;
          }
        } catch (err) {
          console.error('[VD SE shim] message error', err);
        }
      };
      ws.onclose = function () {
        reconnectTimer = setTimeout(connect, 2500);
      };
    } catch (e) {
      reconnectTimer = setTimeout(connect, 2500);
    }
  }

  connect();
})();