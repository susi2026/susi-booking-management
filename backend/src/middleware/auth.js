import {
  createAuthClient,
  supabaseAdmin
} from '../database/supabase.js';

export async function authenticate(req, res, next) {
  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    const token = authorization.slice(7).trim();

    const client = createAuthClient();

    const { data, error } = await client.auth.getUser(token);

    if (error || !data.user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired session'
      });
    }

    const { data: profile, error: profileError } =
      await supabaseAdmin
        .from('profiles')
        .select('id, full_name, role, is_active')
        .eq('id', data.user.id)
        .maybeSingle();

    if (profileError) {
      throw profileError;
    }

    if (!profile || !profile.is_active) {
      return res.status(403).json({
        success: false,
        message: 'Account access denied'
      });
    }

    req.user = {
      id: data.user.id,
      email: data.user.email,
      fullName: profile.full_name,
      role: profile.role
    };

    req.accessToken = token;

    next();

  } catch (error) {
    next(error);
  }
}

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions'
      });
    }

    next();
  };
}