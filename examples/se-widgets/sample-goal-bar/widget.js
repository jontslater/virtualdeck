let fields = {};
let goalKeys = {
  follower: { goal: 'follower-goal', session: 'follower-session' },
  subscriber: { goal: 'subscriber-goal', session: 'subscriber-session' },
  cheer: { goal: 'cheer-goal', session: 'cheer-session' },
  tip: { goal: 'tip-goal', session: 'tip-session' },
};

function pickGoalType() {
  return (fields.goalType || 'follower').toLowerCase();
}

function readProgress(sessionData) {
  const type = pickGoalType();
  const keys = goalKeys[type] || goalKeys.follower;
  const goal = sessionData[keys.goal] || { amount: 0, target: 100 };
  const current = Number(goal.amount) || 0;
  const target = Number(goal.target) || 100;
  return { current, target, type };
}

function render(sessionData) {
  const { current, target } = readProgress(sessionData);
  const fill = document.getElementById('goal-fill');
  const prog = document.getElementById('goal-progress');
  const pct = document.getElementById('goal-percent');
  const title = document.getElementById('goal-title');
  const pctVal = target > 0 ? Math.min(100, (current / target) * 100) : 0;
  if (fill) fill.style.width = pctVal + '%';
  if (prog) prog.textContent = current + ' / ' + target;
  if (pct) pct.textContent = fields.showPercent ? Math.round(pctVal) + '%' : '';
  if (title) title.textContent = fields.titleText || 'Goal';
}

function sessionFromDetail(detail) {
  if (!detail) return {};
  if (detail.session && detail.session.data) return detail.session.data;
  if (detail.session) return detail.session;
  return {};
}

window.addEventListener('onWidgetLoad', function (obj) {
  fields = (obj.detail && obj.detail.fieldData) || {};
  render(sessionFromDetail(obj.detail));
});

window.addEventListener('onSessionUpdate', function (obj) {
  render(sessionFromDetail(obj.detail));
});

window.addEventListener('onEventReceived', function (obj) {
  const listener = obj.detail && obj.detail.listener;
  if (!listener || listener === 'kvstore:update') return;
  if (listener.indexOf('-latest') !== -1) {
    const fill = document.getElementById('goal-fill');
    if (fill) {
      fill.style.filter = 'brightness(1.4)';
      setTimeout(() => {
        fill.style.filter = '';
      }, 400);
    }
  }
});