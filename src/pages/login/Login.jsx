import { useEffect } from 'react';
import css from './login.css?inline';
import initLoginPage from './login.legacy.js';
import { redirectIfAuthenticated } from '../../auth';

// Static markup, created once so React never re-renders over what the page script builds.
const markup = (
  <>
    <div className="bloom"></div>
    <div className="drops" id="drops"></div>

    <div className="login-viewport">
      {/* =========================================================================
          LEFT SIDE: TOP-LEFT SKY BRANDING + UNOBSTRUCTED REAL SCENE + WAVE PILLARS
          ========================================================================= */}
      <div className="login-left-area">
        <div className="left-hero-branding">
          <div className="hero-meta-row">
            <span className="hero-live-badge">
              <span className="live-dot"></span>
              SDMA &bull; NDRF Command
            </span>
            <span className="hero-clock-pill" title="Indian Standard Time">
              <i className="far fa-clock"></i>
              <span id="clkTime">--:--:--</span>
              <span className="clk-sep">&bull;</span>
              <span id="clkDate">-- --- ----</span>
            </span>
          </div>

          <div className="brand-logo-lockup">
            <div className="logo-medallion">
              <svg className="waterdrop-house-logo" viewBox="0 0 80 92" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M40 4 C40 4, 8 46, 8 62 A32 32 0 0 0 72 62 C72 46, 40 4, 40 4 Z" fill="#0284c7" />
                <path d="M40 26 L58 41 L53 41 L53 62 L27 62 L27 41 L22 41 Z" fill="#ffffff" />
                <rect x="36" y="48" width="8" height="14" fill="#0284c7" rx="1.5" />
                <rect x="46" y="44" width="4.5" height="4.5" fill="#0284c7" rx="0.8" />
                <rect x="47" y="30" width="3.5" height="6" fill="#ffffff" />
                <path d="M14 69 Q27 75 42 69 T70 71" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" fill="none" />
                <path d="M20 77 Q32 83 48 77 T64 79" stroke="#bae6fd" strokeWidth="2.5" strokeLinecap="round" fill="none" />
              </svg>
            </div>
            <div className="brand-text-block">
              <h1 className="brand-main-title">NEERAKSHAK</h1>
              <div className="brand-sub-divider">
                <span className="dash"></span>
                <span className="sub-text">Flood Management System</span>
                <span className="dash"></span>
              </div>
            </div>
          </div>

          <div className="brand-slogan-block">
            <h2 className="slogan-title">Together for a Safer Tomorrow</h2>
            <div className="slogan-tagline">
              <span>Monitor</span>
              <span className="dot">&bull;</span>
              <span>Coordinate</span>
              <span className="dot">&bull;</span>
              <span>Respond</span>
            </div>
          </div>
        </div>

        <div className="left-bottom-pillars">
          <div className="pillar-item">
            <i className="fas fa-shield-halved"></i>
            <span>Disaster Preparedness</span>
          </div>
          <span className="pillar-sep">|</span>
          <div className="pillar-item">
            <i className="fas fa-users-gear"></i>
            <span>Efficient Coordination</span>
          </div>
          <span className="pillar-sep">|</span>
          <div className="pillar-item">
            <i className="fas fa-handshake-angle"></i>
            <span>Timely Relief</span>
          </div>
          <span className="pillar-sep">|</span>
          <div className="pillar-item">
            <i className="fas fa-chart-line"></i>
            <span>Safer Community</span>
          </div>
        </div>
      </div>

      {/* =========================================================================
          RIGHT SIDE: COMPLETELY REDESIGNED COMMAND AUTHENTICATION FORM CARD
          ========================================================================= */}
      <div className="login-right-area">
        <div className="card-wrap" id="tilt">
          <div className="card">
            {/* Dark Navy Command Header Banner */}
            <div className="card-head">
              <div className="card-head-left">
                <div className="lock-circle-icon">
                  <i className="fas fa-shield-halved"></i>
                </div>
                <div className="card-head-text">
                  <div className="card-kicker">SECURE ACCESS GATEWAY</div>
                  <h2 className="card-login-title">Officer Sign In</h2>
                </div>
              </div>
              <a href="/" className="citizen-portal-link" title="Go to Public Citizen Portal">
                <i className="fas fa-globe"></i>
                <span>Public Portal</span>
              </a>
            </div>

            {/* Form Body */}
            <div className="card-body">
              {/* Step 1: Role Switcher Dock */}
              <div className="field-section-label">
                <span>1. Select Operational Role</span>
                <span className="enc-badge"><i className="fas fa-lock"></i> TLS 1.3</span>
              </div>

              <div className="roles" id="roles">
                <button type="button" className="role active" data-role="admin" style={{ "--c": "#0066cc", "--c2": "#0284c7" }}>
                  <i className="fas fa-gear"></i>
                  <span>Admin</span>
                </button>
                <button type="button" className="role" data-role="authority" style={{ "--c": "#0066cc", "--c2": "#0284c7" }}>
                  <i className="fas fa-users"></i>
                  <span>Authority</span>
                </button>
                <button type="button" className="role" data-role="godown" style={{ "--c": "#0066cc", "--c2": "#0284c7" }}>
                  <i className="fas fa-warehouse"></i>
                  <span>Godown</span>
                </button>
                <button type="button" className="role" data-role="ground" style={{ "--c": "#0066cc", "--c2": "#0284c7" }}>
                  <i className="fas fa-helmet-safety"></i>
                  <span>Ground</span>
                </button>
                <button type="button" className="role" data-role="monitoring" style={{ "--c": "#0066cc", "--c2": "#0284c7" }}>
                  <i className="fas fa-chart-line"></i>
                  <span>Monitor</span>
                </button>
              </div>

              {/* Active Role Context Line */}
              <div className="role-desc" id="roleDesc"></div>

              <form id="loginForm" noValidate autoComplete="off">
                {/* Step 2: Jurisdiction Basin Selector */}
                <div className="form-field-block">
                  <label className="field-label" htmlFor="basinSelect">
                    <i className="fas fa-water"></i> River Basin Jurisdiction
                  </label>
                  <div className="basin-select-container">
                    <select className="basin-select-dropdown" id="basinSelect" defaultValue="bk" aria-label="Select River Basin Jurisdiction">
                      <option value="bk">Bihar &bull; Kosi River Basin (ad1558bk)</option>
                      <option value="ab">Assam &bull; Brahmaputra Basin (ad2491ab)</option>
                      <option value="bg">Bihar &bull; Ganga &amp; Son Basin (ad3310bg)</option>
                      <option value="ug">UP &bull; Ganga &amp; Yamuna Basin (ad4129ug)</option>
                      <option value="om">Odisha &bull; Mahanadi Basin (ad5912om)</option>
                      <option value="mp">Maharashtra &bull; Panchganga Basin (ad6481mp)</option>
                    </select>
                    <i className="fas fa-chevron-down select-caret" aria-hidden="true"></i>
                  </div>
                </div>

                {/* Step 3: Officer ID + Password Grid */}
                <div className="form-field-block">
                  <label className="field-label" htmlFor="uid">
                    <i className="fas fa-id-badge"></i> Designated Officer ID
                  </label>
                  <div className="input-box">
                    <i className="fas fa-user input-leading-icon"></i>
                    <input id="uid" type="text" placeholder="e.g. ad1558bk" spellCheck="false" autoCapitalize="none" />
                  </div>
                  <div className="uid-format-hint" id="uidFormatHint">
                    <i className="fas fa-id-card-clip"></i>
                    <span>Format: <strong>ad</strong> + <strong>1558</strong> + <strong>bk</strong></span>
                  </div>
                </div>

                {/* Password & Security Verification Paired Row */}
                <div className="auth-credentials-grid">
                  <div className="form-field-block">
                    <label className="field-label" htmlFor="pwd">
                      <i className="fas fa-key"></i> Security PIN
                    </label>
                    <div className="input-box">
                      <i className="fas fa-lock input-leading-icon"></i>
                      <input id="pwd" type="password" placeholder="Enter PIN" />
                      <button type="button" className="password-eye-btn" id="eye" aria-label="Show password">
                        <i className="fas fa-eye-slash"></i>
                      </button>
                    </div>
                    <div className="caps-alert" id="caps">
                      <i className="fas fa-triangle-exclamation"></i> Caps Lock ON
                    </div>
                  </div>

                  <div className="form-field-block">
                    <label className="field-label" htmlFor="capA">
                      <i className="fas fa-shield-check"></i> Verification
                    </label>
                    <div className="security-capsule">
                      <div className="captcha">
                        <span id="capQ">7 + 5 = ?</span>
                        <button type="button" id="capRefresh" aria-label="New question" title="Refresh challenge">
                          <i className="fas fa-rotate"></i>
                        </button>
                      </div>
                      <div className="cap-divider" aria-hidden="true"></div>
                      <div className="cap-answer-box">
                        <input id="capA" type="text" inputMode="numeric" placeholder="Ans" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Options Row */}
                <div className="remember-forgot-row">
                  <label className="remember-check">
                    <input type="checkbox" id="rem" />
                    <span className="toggle-track" aria-hidden="true"></span>
                    <span>Keep me signed in</span>
                  </label>
                  <a href="#" id="forgot" className="forgot-pwd-link">
                    <i className="far fa-circle-question"></i> Forgot PIN?
                  </a>
                </div>

                {/* Validation Messages */}
                <div className="msg" id="msg"></div>

                {/* Primary CTA */}
                <button type="submit" className="login-submit-btn" id="btn">
                  <i className="fas fa-arrow-right-to-bracket"></i>
                  <span>Sign In to Command Portal</span>
                </button>

                {/* Quick Drill Access Drawer */}
                <div className="demo-launcher-strip">
                  <span className="demo-label"><i className="fas fa-terminal"></i> Drill Access</span>
                  <div className="demo-actions">
                    <button type="button" className="demo-pill" id="demoFill" title="Auto-fill sample credentials">
                      <i className="fas fa-wand-magic-sparkles"></i> Auto-fill
                    </button>
                    <button type="button" className="demo-pill instant" id="demoGo" title="Instant 1-click bypass enter">
                      <i className="fas fa-bolt"></i> Instant Enter
                    </button>
                  </div>
                </div>
              </form>
            </div>

            {/* Clean Footer Bar */}
            <div className="card-subfooter">
              <span className="security-tagline">
                <i className="fas fa-circle-check"></i> Government Disaster Response Network
              </span>
              <span className="version-tag">v2.6</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    {/* Official Password Assistance & Helpline Modal */}
    <div className="forgot-modal-overlay" id="forgotModal">
      <div className="forgot-modal-card">
        <div className="forgot-modal-head">
          <div className="forgot-modal-title-wrap">
            <div className="forgot-modal-icon">
              <i className="fas fa-shield-halved"></i>
            </div>
            <div>
              <h3 className="forgot-title">Official Password Assistance</h3>
              <p className="forgot-subtitle">SDMA &bull; District Emergency Operation Centre (DEOC)</p>
            </div>
          </div>
          <button type="button" className="forgot-close-btn" id="forgotClose" aria-label="Close modal">
            <i className="fas fa-xmark"></i>
          </button>
        </div>

        <div className="forgot-modal-body">
          <div className="forgot-notice-box">
            <i className="fas fa-circle-info"></i>
            <p>
              Official designated officer credentials are encrypted and centrally provisioned.
              For emergency access during flood response or operational drills, use the verified channels below:
            </p>
          </div>

          <div className="forgot-helpline-grid">
            <div className="forgot-helpline-card">
              <i className="fas fa-phone-volume"></i>
              <div>
                <strong>District DEOC Helpline</strong>
                <span>1077 (Toll-Free)</span>
              </div>
            </div>
            <div className="forgot-helpline-card">
              <i className="fas fa-tower-broadcast"></i>
              <div>
                <strong>National Emergency</strong>
                <span>112 (SDRF &amp; NDRF)</span>
              </div>
            </div>
            <div className="forgot-helpline-card">
              <i className="fas fa-building-shield"></i>
              <div>
                <strong>State Control Room</strong>
                <span>1070 (24&times;7 Operations)</span>
              </div>
            </div>
            <div className="forgot-helpline-card">
              <i className="fas fa-envelope"></i>
              <div>
                <strong>Official Email Support</strong>
                <span>deoc.support@neerakshak.gov.in</span>
              </div>
            </div>
          </div>

          <div className="forgot-demo-action-box">
            <div className="forgot-demo-text">
              <strong>Need Immediate Evaluation / Drill Access?</strong>
              <p>You can automatically apply the official training passkey (<code>demo@1234</code>) to your selected role.</p>
            </div>
            <button type="button" className="btn-apply-demo-pin" id="forgotApplyDemo">
              <i className="fas fa-key"></i>
              <span>Apply demo@1234 &amp; Continue</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    {/* Full Screen Portal Wipe Transition on Login */}
    <div className="portal-wipe" id="wipe">
      <div>
        <span className="ring" style={{ display: "block" }}></span>
        <span id="wipeTxt">Entering portal…</span>
        <small>Establishing secure district session</small>
      </div>
    </div>
  </>
);

export default function Login() {
  useEffect(() => {
    if (redirectIfAuthenticated()) return;
    document.title = "Login to NEERAKSHAK – Official Portal";
    initLoginPage();

    const handlePageshow = () => {
      redirectIfAuthenticated();
    };
    window.addEventListener('pageshow', handlePageshow);
    return () => window.removeEventListener('pageshow', handlePageshow);
  }, []);

  return (
    <>
      <style>{css}</style>
      {markup}
    </>
  );
}
