/** Built-in sample widget id (always available on free tier). */
const SAMPLE_WIDGET_ID = 'vd-sample-goal-bar';

/** In-app help doc opened from Tools → Custom Goal Widget. */
const SE_WIDGET_HELP_URL = 'https://virtualdeck.app/help/custom-goal-widget';

/** Max custom zip imports on free tier (sample excluded). */
const FREE_CUSTOM_SE_WIDGET_CAP = 0;

/** Max custom imports when licensed (null = unlimited). */
const PRO_CUSTOM_SE_WIDGET_CAP = null;

const WIDGET_FILE_ROLES = ['html', 'css', 'js', 'fields'];

/** Recognized basenames (without extension) for each role. */
const ROLE_BASENAME_HINTS = {
  html: ['widget', 'index', 'html', 'overlay'],
  css: ['widget', 'style', 'styles', 'css'],
  js: ['widget', 'script', 'code', 'js'],
  fields: ['fields', 'field', 'config', 'data'],
};

module.exports = {
  SAMPLE_WIDGET_ID,
  SE_WIDGET_HELP_URL,
  FREE_CUSTOM_SE_WIDGET_CAP,
  PRO_CUSTOM_SE_WIDGET_CAP,
  WIDGET_FILE_ROLES,
  ROLE_BASENAME_HINTS,
};