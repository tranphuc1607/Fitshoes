let loading;

export function loadGoogleIdentity() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const script = document.querySelector('script[src="https://accounts.google.com/gsi/client"]') || document.createElement('script');
    const finish = () => {
      cleanup();
      if (window.google?.accounts?.id) resolve(window.google.accounts.id);
      else reject(new Error('Không tải được đăng nhập Google. Vui lòng tải lại trang.'));
    };
    const fail = () => {
      cleanup();
      reject(new Error('Không tải được đăng nhập Google. Vui lòng kiểm tra kết nối và tải lại trang.'));
    };
    const timeout = setTimeout(fail, 15000);
    function cleanup() {
      clearTimeout(timeout);
      script.removeEventListener('load', finish);
      script.removeEventListener('error', fail);
    }
    script.addEventListener('load', finish);
    script.addEventListener('error', fail);
    if (!script.src) {
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      document.head.appendChild(script);
    }
  }).catch(error => { loading = null; throw error; });
  return loading;
}
