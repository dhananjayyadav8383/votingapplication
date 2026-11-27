import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { ANDROID_PROJECT_FILES } from '../data/step2Data';

type PreviewScreen = 'auth/sign_in' | 'auth/sign_up' | 'voter/home' | 'admin/dashboard';

interface AuthErrors {
  fullName?: string;
  voterId?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export function Step2AuthComposeView() {
  const [selectedFileId, setSelectedFileId] = useState<string>(ANDROID_PROJECT_FILES[0].id);
  const [copiedFile, setCopiedFile] = useState<boolean>(false);

  // Interactive Android Compose Auth Simulator state
  const [route, setRoute] = useState<PreviewScreen>('auth/sign_in');
  const [fullName, setFullName] = useState<string>('');
  const [voterId, setVoterId] = useState<string>('');
  const [email, setEmail] = useState<string>('voter@university.edu');
  const [password, setPassword] = useState<string>('VotePass2026');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [authBannerError, setAuthBannerError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<AuthErrors>({});
  const [simulateErrorMode, setSimulateErrorMode] = useState<'none' | 'invalid' | 'duplicate'>('none');
  const [signedInUser, setSignedInUser] = useState<{
    email: string;
    role: 'VOTER' | 'ADMIN';
  } | null>(null);

  const selectedFile =
    ANDROID_PROJECT_FILES.find((f) => f.id === selectedFileId) ?? ANDROID_PROJECT_FILES[0];

  const handleCopySource = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.code);
      setCopiedFile(true);
      setTimeout(() => setCopiedFile(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  const validateEmail = (val: string): string | undefined => {
    const trimmed = val.trim();
    if (!trimmed) return 'Email address is required';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'Enter a valid email address';
    return undefined;
  };

  const handleSignIn = () => {
    const errors: AuthErrors = {};
    const emailErr = validateEmail(email);
    if (emailErr) errors.email = emailErr;
    if (!password) errors.password = 'Password is required';

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setAuthBannerError(null);
      return;
    }

    setFieldErrors({});
    setAuthBannerError(null);
    setIsLoading(true);

    setTimeout(() => {
      setIsLoading(false);
      if (simulateErrorMode === 'invalid') {
        setAuthBannerError(
          'ERROR_INVALID_CREDENTIAL: Invalid email or password. Please verify your credentials.'
        );
        return;
      }
      const isOfficer = email.trim().toLowerCase().includes('admin') || email.trim().toLowerCase().includes('officer');
      const role = isOfficer ? 'ADMIN' : 'VOTER';
      setSignedInUser({ email: email.trim(), role });
      setRoute(role === 'ADMIN' ? 'admin/dashboard' : 'voter/home');
    }, 550);
  };

  const handleSignUp = () => {
    const errors: AuthErrors = {};
    if (fullName.trim().length < 2) errors.fullName = 'Enter your full legal name';
    if (voterId.trim().length < 5) errors.voterId = 'Enter a valid ID (min 5 chars)';
    const emailErr = validateEmail(email);
    if (emailErr) errors.email = emailErr;
    if (password.length < 8) errors.password = 'Password must be at least 8 characters';
    else if (!/\d/.test(password)) errors.password = 'Include at least one number';
    else if (!/[A-Z]/.test(password)) errors.password = 'Include at least one uppercase letter';
    if (confirmPassword !== password) errors.confirmPassword = 'Passwords do not match';

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setAuthBannerError(null);
      return;
    }

    setFieldErrors({});
    setAuthBannerError(null);
    setIsLoading(true);

    setTimeout(() => {
      setIsLoading(false);
      if (simulateErrorMode === 'duplicate') {
        setAuthBannerError(
          'ERROR_EMAIL_ALREADY_IN_USE: An account already exists for this email address.'
        );
        return;
      }
      setSignedInUser({ email: email.trim(), role: 'VOTER' });
      setRoute('voter/home');
    }, 600);
  };

  const handleSignOut = () => {
    setSignedInUser(null);
    setAuthBannerError(null);
    setFieldErrors({});
    setRoute('auth/sign_in');
  };

  const switchAuthRoute = (target: 'auth/sign_in' | 'auth/sign_up') => {
    setFieldErrors({});
    setAuthBannerError(null);
    setRoute(target);
  };

  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <p className="text-xs font-medium text-slate-500">
          Step 2 · Kotlin + Jetpack Compose Project Skeleton, Theme & Auth
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
          Android Project Setup, Material 3 Auth & Role Routing
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Real Android Kotlin and Gradle source files have been generated under{' '}
          <code className="font-mono text-xs text-slate-800">android/</code>. Test the Material 3
          Sign-In / Sign-Up flows, validation rules, and Voter vs. Admin navigation transitions
          below, or inspect and copy the Kotlin source files.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Interactive Material 3 Phone Preview */}
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Compose Auth &amp; Routing Preview
              </h2>
              <p className="font-mono text-xs text-blue-700 mt-0.5">
                route: {route}
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setEmail('voter@university.edu');
                  setPassword('VotePass2026');
                  setSimulateErrorMode('none');
                  switchAuthRoute('auth/sign_in');
                }}
                className="rounded px-2 py-1 text-xs font-medium text-slate-700 hover:bg-white"
              >
                Voter Preset
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('admin.officer@university.edu');
                  setPassword('AdminPass2026');
                  setSimulateErrorMode('none');
                  switchAuthRoute('auth/sign_in');
                }}
                className="rounded px-2 py-1 text-xs font-medium text-slate-700 hover:bg-white"
              >
                Admin Preset
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">Firebase Auth Response:</span>
            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
              {(
                [
                  { id: 'none', label: 'Success' },
                  { id: 'invalid', label: 'Bad Creds' },
                  { id: 'duplicate', label: 'Duplicate Email' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setSimulateErrorMode(mode.id)}
                  className={`rounded px-2 py-1 text-xs font-medium transition-colors ${
                    simulateErrorMode === mode.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {/* Android Device Surface */}
          <div className="mx-auto max-w-[340px] rounded-2xl border-4 border-slate-900 bg-[#F8FAFC] p-5 shadow-sm">
            {route === 'auth/sign_in' && (
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-semibold text-[#1D4ED8]">FaceVote</p>
                  <h3 className="mt-1 text-lg font-semibold text-slate-900">
                    Sign in to your account
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Voters and election officers sign in with registered credentials.
                  </p>
                </div>

                {authBannerError && (
                  <div className="flex items-start gap-2 rounded-md bg-[#FEE2E2] p-2.5 text-xs text-[#7F1D1D]">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{authBannerError}</span>
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Email address
                    </label>
                    <input
                      type="email"
                      value={email}
                      disabled={isLoading}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setFieldErrors((p) => ({ ...p, email: undefined }));
                      }}
                      className={`mt-1 w-full rounded-md border bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none ${
                        fieldErrors.email
                          ? 'border-red-600'
                          : 'border-slate-300 focus:border-[#1D4ED8]'
                      }`}
                    />
                    {fieldErrors.email && (
                      <p className="mt-1 text-[11px] text-red-600">{fieldErrors.email}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">Password</label>
                    <div className="relative mt-1">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        disabled={isLoading}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setFieldErrors((p) => ({ ...p, password: undefined }));
                        }}
                        className={`w-full rounded-md border bg-white py-2 pl-3 pr-9 text-xs text-slate-900 focus:outline-none ${
                          fieldErrors.password
                            ? 'border-red-600'
                            : 'border-slate-300 focus:border-[#1D4ED8]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p className="mt-1 text-[11px] text-red-600">{fieldErrors.password}</p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleSignIn}
                  className="flex h-10 w-full items-center justify-center rounded-full bg-[#1D4ED8] text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-70"
                >
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign In'}
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => switchAuthRoute('auth/sign_up')}
                  className="w-full py-1 text-center text-xs font-medium text-[#1D4ED8] hover:underline"
                >
                  New voter? Register an account
                </button>
              </div>
            )}

            {route === 'auth/sign_up' && (
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-semibold text-[#1D4ED8]">Voter Registration</p>
                  <h3 className="mt-1 text-lg font-semibold text-slate-900">
                    Create voter account
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Initializes as VOTER (Pending) until face enrollment completes.
                  </p>
                </div>

                {authBannerError && (
                  <div className="flex items-start gap-2 rounded-md bg-[#FEE2E2] p-2.5 text-xs text-[#7F1D1D]">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{authBannerError}</span>
                  </div>
                )}

                <div className="space-y-2.5">
                  <div>
                    <input
                      type="text"
                      placeholder="Full legal name"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        setFieldErrors((p) => ({ ...p, fullName: undefined }));
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                    />
                    {fieldErrors.fullName && (
                      <p className="mt-0.5 text-[11px] text-red-600">{fieldErrors.fullName}</p>
                    )}
                  </div>

                  <div>
                    <input
                      type="text"
                      placeholder="National or Organization ID"
                      value={voterId}
                      onChange={(e) => {
                        setVoterId(e.target.value);
                        setFieldErrors((p) => ({ ...p, voterId: undefined }));
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                    />
                    {fieldErrors.voterId && (
                      <p className="mt-0.5 text-[11px] text-red-600">{fieldErrors.voterId}</p>
                    )}
                  </div>

                  <div>
                    <input
                      type="email"
                      placeholder="Email address"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setFieldErrors((p) => ({ ...p, email: undefined }));
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                    />
                    {fieldErrors.email && (
                      <p className="mt-0.5 text-[11px] text-red-600">{fieldErrors.email}</p>
                    )}
                  </div>

                  <div>
                    <input
                      type="password"
                      placeholder="Password (8+ chars, upper + digit)"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setFieldErrors((p) => ({ ...p, password: undefined }));
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                    />
                    {fieldErrors.password && (
                      <p className="mt-0.5 text-[11px] text-red-600">{fieldErrors.password}</p>
                    )}
                  </div>

                  <div>
                    <input
                      type="password"
                      placeholder="Confirm password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                    />
                    {fieldErrors.confirmPassword && (
                      <p className="mt-0.5 text-[11px] text-red-600">
                        {fieldErrors.confirmPassword}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleSignUp}
                  className="flex h-10 w-full items-center justify-center rounded-full bg-[#1D4ED8] text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-70"
                >
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create Account'}
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => switchAuthRoute('auth/sign_in')}
                  className="w-full py-1 text-center text-xs font-medium text-[#1D4ED8] hover:underline"
                >
                  Already registered? Sign in
                </button>
              </div>
            )}

            {(route === 'voter/home' || route === 'admin/dashboard') && (
              <div className="space-y-4 py-4">
                <div className="flex items-center gap-2 text-[#0F766E]">
                  {route === 'admin/dashboard' ? (
                    <ShieldCheck className="h-5 w-5" />
                  ) : (
                    <UserCheck className="h-5 w-5" />
                  )}
                  <span className="font-mono text-xs font-semibold">
                    ROLE: {signedInUser?.role}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    {route === 'admin/dashboard'
                      ? 'Election Officer Console'
                      : 'Voter Workspace'}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Authenticated as {signedInUser?.email}
                  </p>
                </div>

                <div className="rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-600">
                  {route === 'admin/dashboard'
                    ? 'NavHost cleared auth backstack (popUpTo(0)). Ready for election lifecycle, candidate management, and audit logs.'
                    : 'NavHost cleared auth backstack (popUpTo(0)). Ready for face biometric enrollment and active ballot casting.'}
                </div>

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Android Source Code Browser */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold text-slate-700 mb-2.5">
              Generated Android Project Files ({ANDROID_PROJECT_FILES.length} core files on disk)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ANDROID_PROJECT_FILES.map((file) => {
                const active = file.id === selectedFile.id;
                const shortName = file.path.split('/').pop();
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setSelectedFileId(file.id)}
                    className={`rounded-md px-2.5 py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {shortName}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="font-mono text-xs font-medium text-blue-700">{selectedFile.path}</p>
              <p className="mt-1 text-xs text-slate-600">{selectedFile.summary}</p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-950 text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
              <p className="font-mono text-xs text-slate-300">{selectedFile.path}</p>
              <button
                type="button"
                onClick={handleCopySource}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {copiedFile ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Copied File</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy File</span>
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-[500px] overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-200">
              {selectedFile.code}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
