import {
  createAuthClient,
  supabaseAdmin
} from '../database/supabase.js';

async function getProfile(userId) {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, role, is_active')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

function formatSession(session, user, profile) {
  return {
    user: {
      id: user.id,
      email: user.email,
      fullName: profile.full_name,
      role: profile.role
    },

    session: {
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      expiresAt: session.expires_at,
      expiresIn: session.expires_in,
      tokenType: session.token_type
    }
  };
}

// LOGIN
export async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    const client = createAuthClient();

    const { data, error } =
      await client.auth.signInWithPassword({
        email,
        password
      });

    if (error || !data.session || !data.user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    const profile = await getProfile(data.user.id);

    if (!profile || !profile.is_active) {
      await client.auth.signOut({ scope: 'local' });

      return res.status(403).json({
        success: false,
        message: 'Account access denied'
      });
    }

    return res.json({
      success: true,
      message: 'Login successful',
      data: formatSession(
        data.session,
        data.user,
        profile
      )
    });

  } catch (error) {
    next(error);
  }
}

// CURRENT USER
export function getMe(req, res) {
  return res.json({
    success: true,
    data: req.user
  });
}

// REFRESH SESSION
export async function refresh(req, res, next) {
  try {
    const client = createAuthClient();

    const { data, error } =
      await client.auth.refreshSession({
        refresh_token: req.body.refreshToken
      });

    if (error || !data.session || !data.user) {
      return res.status(401).json({
        success: false,
        message: 'Session expired. Please login again.'
      });
    }

    const profile = await getProfile(data.user.id);

    if (!profile || !profile.is_active) {
      await client.auth.signOut({ scope: 'local' });

      return res.status(403).json({
        success: false,
        message: 'Account access denied'
      });
    }

    return res.json({
      success: true,
      message: 'Session refreshed',
      data: formatSession(
        data.session,
        data.user,
        profile
      )
    });

  } catch (error) {
    next(error);
  }
}

// LOGOUT
export async function logout(req, res, next) {
  try {
    const { error } =
      await supabaseAdmin.auth.admin.signOut(
        req.accessToken,
        'local'
      );

    if (error) {
      throw error;
    }

    return res.json({
      success: true,
      message: 'Logout successful'
    });

  } catch (error) {
    next(error);
  }
}

// CHANGE PASSWORD
export async function changePassword(req, res, next) {
  try {
    const {
      currentPassword,
      newPassword
    } = req.body;

    const client = createAuthClient();

    const { data, error } =
      await client.auth.signInWithPassword({
        email: req.user.email,
        password: currentPassword
      });

    if (
      error ||
      !data.user ||
      data.user.id !== req.user.id
    ) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    const { error: updateError } =
      await supabaseAdmin.auth.admin.updateUserById(
        req.user.id,
        {
          password: newPassword
        }
      );

    if (updateError) {
      await client.auth.signOut({ scope: 'local' });
      throw updateError;
    }

    const { error: signOutError } =
      await supabaseAdmin.auth.admin.signOut(
        data.session.access_token,
        'global'
      );

    if (signOutError) {
      req.log?.error(
        { err: signOutError },
        'Password changed but session revocation failed'
      );
    }

    return res.json({
      success: true,
      message: 'Password updated. Please login again.',
      requireLogin: true
    });

  } catch (error) {
    next(error);
  }
}