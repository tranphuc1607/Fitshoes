import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { loginUser, loginGoogle, getAuthConfig } from '../services/api';
import { loadGoogleIdentity } from '../services/googleIdentity';

export default function LoginPage() {
  const { t } = useLanguage();
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect') || '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [googleStatus, setGoogleStatus] = useState('Đang tải đăng nhập Google…');
  const googleButton = useRef(null);

  useEffect(() => { document.title = `${t('login.title')} — FitShoes`; }, [t]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await loginUser(email, password);
      if (res.data?.user) {
        login(res.data.user, res.data?.token);
        navigate(redirectTo);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
    }
  }

  useEffect(() => {
    let active = true;
    async function initializeGoogle() {
      try {
        let clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
        if (!clientId || /your_|placeholder/i.test(clientId)) {
          clientId = (await getAuthConfig()).data.googleClientId;
        }
        if (!active) return;
        if (!clientId) {
          setGoogleStatus('Đăng nhập Google chưa được cấu hình.');
          return;
        }
        const identity = await loadGoogleIdentity();
        if (!active || !googleButton.current) return;
        identity.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!active) return;
          try {
            const res = await loginGoogle(response.credential);
            if (!active) return;
            if (res.data?.user && res.data?.token) {
              login(res.data.user, res.data.token);
              navigate(redirectTo);
            }
          } catch (err) { if (active) setError(err.response?.data?.message || 'Đăng nhập Google thất bại'); }
        },
      });
        googleButton.current.replaceChildren();
        identity.renderButton(googleButton.current, { theme: 'outline', size: 'large', width: 320 });
        setGoogleStatus('');
      } catch (err) {
        if (active) setGoogleStatus(err.message || 'Không thể tải đăng nhập Google.');
      }
    }
    initializeGoogle();
    return () => { active = false; };
  }, [login, navigate, redirectTo]);

  return (
    <div className="auth-body">
      <div className="auth-wrapper">
        <div className="auth-container">
          <div className="auth-brand">
            <div className="brand-logo">👟</div>
            <h1>{t('login.brandTitle')}</h1>
            <p>{t('login.brandSubtitle')}</p>
            <div className="brand-features">
              <div className="feature-item"><i className="fa fa-truck"></i> {t('login.feature1')}</div>
              <div className="feature-item"><i className="fa fa-refresh"></i> {t('login.feature2')}</div>
              <div className="feature-item"><i className="fa fa-shield"></i> {t('login.feature3')}</div>
            </div>
          </div>

          <div className="auth-form-container">
            <form className="auth-form" onSubmit={handleSubmit}>
              <h2>{t('login.title')}</h2>
              <p className="auth-form-subtitle">{t('login.subtitle')}</p>

              {error && <div style={{ color: '#d32f2f', fontSize: '1.2rem', marginBottom: '1rem' }}>{error}</div>}

              <div className="form-group">
                <label><i className="fa fa-envelope"></i> {t('login.email')}</label>
                <input type="email" className="auth-input" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="form-group">
                <label><i className="fa fa-lock"></i> {t('login.password')}</label>
                <div className="password-wrapper">
                  <input type={showPw ? 'text' : 'password'} className="auth-input" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  <button type="button" className="toggle-password" onClick={() => setShowPw(!showPw)} title={showPw ? t('login.hidePassword') : t('login.showPassword')}>
                    <i className={`fa ${showPw ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                  </button>
                </div>
              </div>
              <button type="submit" className="btn-auth-submit">{t('login.submit')} <i className="fa fa-arrow-right"></i></button>

              <div className="auth-divider">{t('login.or')}</div>
              <div className="google-signin-wrapper">
                <div id="google-signin-btn" ref={googleButton}></div>
                {googleStatus && <p role="status">{googleStatus}</p>}
                <p className="google-note">{t('login.googleNote')}</p>
              </div>

              <div className="auth-footer">
                <p>{t('login.noAccount')} <Link to="/register" className="auth-link">{t('login.register')}</Link></p>
                <Link to="/" className="auth-back-link"><i className="fa fa-arrow-left"></i> {t('login.backHome')}</Link>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
