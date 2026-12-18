// إنشاء عميل Supabase من الإعدادات العامة في js/config.js
(function (global) {
  const cfg = global.TW_CONFIG || {};
  const sdk = global.supabase;

  if (!sdk || typeof sdk.createClient !== 'function') {
    console.warn('Supabase SDK is not loaded.');
    global.sb = null;
    return;
  }

  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_KEY) {
    console.warn('Supabase configuration is missing.');
    global.sb = null;
    return;
  }

  const projectUrl = new URL(cfg.SUPABASE_URL).origin;
  global.sb = sdk.createClient(projectUrl, cfg.SUPABASE_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: global.localStorage
    }
  });
})(window);
