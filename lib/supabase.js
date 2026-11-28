import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!supabaseUrl) {
  throw new Error('NEXT_PUBLIC_SUPABASE_URL tanımlı değil')
}

if (!supabaseAnonKey) {
  throw new Error('NEXT_PUBLIC_SUPABASE_ANON_KEY tanımlı değil')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export async function getAuthHeader() {
  const {
    data: { session },
  } = await supabase.auth.getSession()

  return session?.access_token
    ? { Authorization: `Bearer ${session.access_token}` }
    : {}
}

function sanitizeUsername(value) {
  if (!value || typeof value !== 'string') return 'dreamer'

  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24)

  return cleaned || 'dreamer'
}

function deriveUsername(user, fallbackEmail = '') {
  const metaUsername =
    user?.user_metadata?.username ||
    user?.user_metadata?.user_name ||
    user?.user_metadata?.preferred_username ||
    user?.user_metadata?.name ||
    user?.user_metadata?.full_name

  const emailBase = fallbackEmail
    ? fallbackEmail.split('@')[0]
    : user?.email
      ? user.email.split('@')[0]
      : 'dreamer'

  return sanitizeUsername(metaUsername || emailBase)
}

// user_profiles.email istemciye kapalı (migration 023): herkese açık anahtarla
// tüm kullanıcıların e-postası okunabiliyordu. select('*') / dönüş '*' artık
// izin hatası verir; istemci yalnızca bu sütunları okur. E-postayı
// auth.users tetikleyicileri (handle_new_user, sync_user_profile_email)
// sunucu tarafında yazıyor.
const PROFILE_COLUMNS = [
  'id', 'username', 'display_name', 'bio', 'avatar_url', 'created_at', 'updated_at',
  'premium_analysis_auras', 'is_private', 'mana_balance', 'lunos_points', 'image_credits',
  'mana_last_reset_at', 'last_pixabay_video_pick_at', 'language', 'gender',
  'profile_visibility', 'last_compass_check_in', 'is_guest', 'language_explicit',
  'last_compass_reading',
].join(', ')

function buildProfilePayload(user, overrides = {}) {
  const now = new Date().toISOString()

  return {
    id: user.id,
    username: overrides.username || deriveUsername(user),
    display_name:
      overrides.display_name ||
      user?.user_metadata?.display_name ||
      user?.user_metadata?.full_name ||
      user?.user_metadata?.name ||
      null,
    avatar_url:
      overrides.avatar_url ||
      user?.user_metadata?.avatar_url ||
      user?.user_metadata?.picture ||
      null,
    updated_at: now,
    ...(overrides.includeCreatedAt ? { created_at: now } : {}),
  }
}

export const auth = {
  async signUp(email, password, username) {
    if (!username || !username.trim()) {
      throw new Error('Kullanıcı adı zorunludur.')
    }

    const safeUsername = sanitizeUsername(username)

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username: safeUsername,
        },
      },
    })

    if (error) throw error

    if (data?.user) {
      await this.ensureProfile(data.user, {
        username: safeUsername,
      })
    }

    return data
  },

  async signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) throw error

    if (data?.user) {
      await this.ensureProfile(data.user)
    }

    return data
  },

  // Şifre sıfırlama e-postası gönderir. Kullanıcı e-postadaki linke
  // tıklayınca Supabase bir "recovery" oturumu açıp aşağıdaki sayfaya
  // yönlendirir; şifre orada updatePassword ile değiştirilir.
  async resetPassword(email) {
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/auth/reset` : undefined

    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
    if (error) throw error
  },

  async updatePassword(newPassword) {
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) throw error
  },

  async signInWithOAuth(providerOrConfig, redirectToArg) {
    let provider = 'google'
    let redirectTo = redirectToArg

    if (typeof providerOrConfig === 'string') {
      provider = providerOrConfig
    } else if (
      providerOrConfig &&
      typeof providerOrConfig === 'object'
    ) {
      provider = providerOrConfig.provider || 'google'
      redirectTo = providerOrConfig.options?.redirectTo
    }

    const fallbackRedirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/auth/callback`
        : undefined

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: redirectTo || fallbackRedirectTo,
      },
    })

    if (error) throw error

    return data
  },

  async exchangeCodeForSession(code) {
    if (!code) {
      throw new Error('OAuth code eksik')
    }

    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (error) throw error

    if (data?.user) {
      await this.ensureProfile(data.user)
    }

    return data
  },

  async signOut() {
    const { error } = await supabase.auth.signOut()

    if (error) throw error

    return true
  },

  async getUser() {
    const { data, error } = await supabase.auth.getUser()

    if (error || !data?.user) return null

    return data.user
  },

  async getProfile(userId) {
    if (!userId) return null

    const { data, error } = await supabase
      .from('user_profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      console.error('Profil alınamadı:', error.message)
      return null
    }

    return data || null
  },

  async ensureProfile(user, overrides = {}) {
    if (!user?.id) return null

    const payload = buildProfilePayload(user, {
      ...overrides,
      includeCreatedAt: true,
    })

    const { data, error } = await supabase
      .from('user_profiles')
      .upsert(payload, {
        onConflict: 'id',
      })
      .select(PROFILE_COLUMNS)
      .maybeSingle()

    if (error) {
      console.error(
        'Profil oluşturulamadı/güncellenemedi:',
        error.message
      )
      return null
    }

    return data || null
  },

  async updateProfile(userId, updates = {}) {
    if (!userId) {
      throw new Error('userId gerekli')
    }

    // email istemciden yazılamaz (upsert'te okunması SELECT izni ister).
    const { email: _ignoredEmail, ...safeUpdates } = updates
    const payload = {
      id: userId,
      ...safeUpdates,
      updated_at: new Date().toISOString(),
    }

    const { data, error } = await supabase
      .from('user_profiles')
      .upsert(payload, {
        onConflict: 'id',
      })
      .select(PROFILE_COLUMNS)
      .maybeSingle()

    if (error) throw error

    return data
  },

  async refreshProfile() {
    const user = await this.getUser()

    if (!user) return null

    return this.ensureProfile(user)
  },

  onAuthStateChange(callback) {
    return supabase.auth.onAuthStateChange(callback)
  },
}
