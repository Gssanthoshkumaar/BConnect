import { useContext, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import Toast from '../components/Toast'
import BrandLogo from '../components/BrandLogo'
import { Droplet, ShieldCheck, HeartPulse, CheckCircle2 } from 'lucide-react'

export default function LoginPage() {
  const { setProfile, createProfile, setGlobalLoading } = useContext(AuthContext)
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState({ type: 'info', message: '' })
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setNotice({ type: 'warning', message: 'Supabase credentials are not configured yet. The app is running in local preview mode.' })
    }
  }, [])

  const handleLogin = async (event) => {
    event.preventDefault()
    setNotice({ type: 'info', message: '' })

    if (!email.trim() || !password.trim()) {
      setNotice({ type: 'error', message: 'Please complete both email and password fields.' })
      return
    }
    
    setLoading(true)
    setGlobalLoading?.({ isVisible: true, message: 'Signing you in...' })

    if (!isSupabaseConfigured) {
      setProfile({
        id: 'demo-user',
        email,
        full_name: 'Demo User',
        blood_group: 'O+',
        city: 'Mumbai',
        availability: 'Available',
        donation_count: 4,
      })
      setNotice({ type: 'success', message: 'Signed in in local preview mode. Redirecting to your dashboard.' })
      setLoading(false)
      setGlobalLoading?.({ isVisible: false, message: '' })
      navigate('/dashboard')
      return
    }

    try {
      const { error, data } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error

      if (data.session?.user) {
        const profileData = await createProfile(data.session.user)
        setProfile(profileData)
        setNotice({ type: 'success', message: 'Welcome back. Redirecting to your dashboard.' })
        navigate('/dashboard')
      }
    } catch (error) {
      console.error('Login failed:', error)
      let message = error?.message || 'Login failed. Please try again.'
      if (error?.message?.toLowerCase().includes('email not confirmed')) {
        message = 'Your email is not confirmed yet. Please check your inbox for the Supabase confirmation link, or disable "Confirm email" in your Supabase Auth settings.'
      } else if (error?.message?.includes('Invalid login credentials')) {
        message = 'Invalid email or password. Please check your credentials.'
      }
      setNotice({ type: 'error', message })
    } finally {
      setLoading(false)
      setGlobalLoading?.({ isVisible: false, message: '' })
    }
  }

  const handleGoogle = async () => {
    setNotice({ type: 'info', message: '' })
    setLoading(true)
    setGlobalLoading?.({ isVisible: true, message: 'Connecting with Google...' })

    try {
      if (!isSupabaseConfigured) {
        await new Promise((resolve) => setTimeout(resolve, 800))
        throw new Error('Supabase is not configured. Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment variables.')
      }

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/dashboard` },
      })
      if (error) throw error
      if (data?.url) window.location.assign(data.url)
    } catch (error) {
      console.error('Google login failed:', error)
      let errorMessage = 'Google sign-in was unsuccessful. Please try again.'
      if (error.message?.includes('not configured') || error.message?.toLowerCase().includes('provider is not enabled')) {
        errorMessage = 'Google sign-in requires Supabase OAuth to be configured. Please go to Supabase → Authentication → Providers → Google and configure your credentials.'
      }
      setNotice({ type: 'error', message: errorMessage })
    } finally {
      setLoading(false)
      setGlobalLoading?.({ isVisible: false, message: '' })
    }
  }

  return (
    <div className="flex min-h-screen bg-white">
      <Toast message={notice.message} type={notice.type} onDismiss={() => setNotice({ type: 'info', message: '' })} />
      
      {/* Left Column - Branding (Hidden on small screens) */}
      <div className="hidden lg:flex w-1/2 bg-gradient-to-br from-[#0f0c0c] to-[#1a0505] p-12 flex-col justify-between relative overflow-hidden">
        {/* Abstract red glow background effect */}
        <div className="absolute top-0 left-0 w-full h-full opacity-30 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-red-900/40 via-transparent to-transparent pointer-events-none" />
        
        <div className="relative z-10 flex items-center gap-3">
          <BrandLogo size={42} />
          <div>
            <h1 className="text-2xl font-bold tracking-wider text-white">B CONNECT</h1>
            <p className="text-[10px] font-semibold tracking-widest text-red-500 uppercase">Connect • Donate • Save Lives</p>
          </div>
        </div>

        <div className="relative z-10 mt-12 mb-auto max-w-lg space-y-6">
          <h2 className="text-5xl font-extrabold leading-tight text-white">
            Together,<br />we can <span className="text-red-500">save</span><br />more <span className="text-red-500">lives.</span>
          </h2>
          <p className="text-sm text-slate-300">Join thousands of donors and make a real difference today.</p>
          
          <div className="space-y-6 pt-6">
            <div className="flex items-start gap-4">
              <div className="mt-1 rounded-full bg-red-500/20 p-2 text-red-500"><ShieldCheck size={20} /></div>
              <div>
                <p className="font-semibold text-white">Quick & Secure</p>
                <p className="text-sm text-slate-400">Safe authentication</p>
              </div>
            </div>
            <div className="flex items-start gap-4">
              <div className="mt-1 rounded-full bg-red-500/20 p-2 text-red-500"><CheckCircle2 size={20} /></div>
              <div>
                <p className="font-semibold text-white">Trusted Community</p>
                <p className="text-sm text-slate-400">Verified donors & requests</p>
              </div>
            </div>
            <div className="flex items-start gap-4">
              <div className="mt-1 rounded-full bg-red-500/20 p-2 text-red-500"><HeartPulse size={20} /></div>
              <div>
                <p className="font-semibold text-white">Life Saving Impact</p>
                <p className="text-sm text-slate-400">Every drop counts</p>
              </div>
            </div>
          </div>
        </div>
        
        {/* CSS Illustration Placeholder for the blood drop */}
        <div className="absolute right-[-40px] bottom-[-20px] opacity-80 pointer-events-none">
           <div className="w-[300px] h-[300px] rounded-full bg-red-600 blur-[80px] absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-20" />
           <Droplet size={380} className="text-red-600 fill-red-600 drop-shadow-[0_0_40px_rgba(220,38,38,0.5)]" strokeWidth={1} />
           <div className="absolute top-[40%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-32 rounded-full border-l-4 border-t-4 border-white/30 rotate-[-15deg] blur-[2px]" />
        </div>

        <div className="relative z-10 text-sm italic text-slate-400 max-w-sm mt-12 border-l-2 border-red-600 pl-4">
          "The blood you donate gives someone another chance at life."
        </div>
      </div>

      {/* Right Column - Form */}
      <div className="flex w-full lg:w-1/2 items-center justify-center p-6 sm:p-12 xl:p-24 relative">
        <div className="w-full max-w-[440px]">
          {/* Mobile Logo */}
          <div className="flex lg:hidden items-center gap-3 mb-10">
            <BrandLogo size={36} />
            <div>
              <h1 className="text-xl font-bold tracking-wider text-slate-900">B CONNECT</h1>
              <p className="text-[9px] font-semibold tracking-widest text-red-500 uppercase">Connect • Donate • Save Lives</p>
            </div>
          </div>

          <div className="space-y-2 mb-10">
            <h2 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
              Welcome Back! <span className="text-2xl">👋</span>
            </h2>
            <p className="text-sm text-slate-500 font-medium">Login to continue your journey</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div className="space-y-1">
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                  <svg className="h-5 w-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>
                </div>
                <input 
                  type="email" 
                  value={email} 
                  onChange={(e) => setEmail(e.target.value)} 
                  required 
                  placeholder="Email address"
                  className="block w-full rounded-xl border border-slate-200 bg-white py-3.5 pl-11 pr-4 text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-1 focus:ring-red-500" 
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                  <svg className="h-5 w-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
                </div>
                <input 
                  type={showPassword ? "text" : "password"} 
                  value={password} 
                  onChange={(e) => setPassword(e.target.value)} 
                  required 
                  placeholder="Password"
                  className="block w-full rounded-xl border border-slate-200 bg-white py-3.5 pl-11 pr-11 text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-1 focus:ring-red-500" 
                />
                <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 flex items-center pr-4 text-slate-400 hover:text-slate-600">
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {showPassword ? (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"></path>
                    )}
                  </svg>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500" />
                <span className="text-slate-600 font-medium">Remember me</span>
              </label>
              <Link to="/forgot-password" className="font-semibold text-red-600 hover:text-red-700">Forgot password?</Link>
            </div>

            <button type="submit" disabled={loading} className="mt-2 w-full rounded-xl bg-red-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60">
              {loading ? 'Signing in...' : 'Login'}
            </button>
          </form>

          <div className="my-8 flex items-center gap-3 text-xs text-slate-400 font-medium">
            <span className="h-px flex-1 bg-slate-200" />
            <span>or continue with</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <div className="space-y-3">
            <button type="button" onClick={handleGoogle} className="w-full flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50">
              <svg className="h-5 w-5" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
              Continue with Google
            </button>
            
            <button type="button" onClick={() => setNotice({ type: 'warning', message: 'Phone authentication is not configured yet.' })} className="w-full flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50">
              <svg className="h-5 w-5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"></path></svg>
              Continue with Phone
            </button>
          </div>

          <p className="mt-8 text-center text-sm font-medium text-slate-600">
            Don't have an account? <Link to="/register" className="font-semibold text-red-600 hover:text-red-700">Register now</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
