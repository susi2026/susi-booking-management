import {
  supabaseAdmin
} from '../database/supabase.js';

import {
  managementListSchema
} from '../validators/management.validator.js';

async function writeAudit(req, action, type, id, details = {}) {
  const { error } = await supabaseAdmin
    .from('audit_logs')
    .insert({
      user_id: req.user.id,
      action,
      entity_type: type,
      entity_id: String(id),
      details
    });

  if (error) {
    req.log?.error(
      { err: error, action },
      'Audit log write failed'
    );
  }
}

// GET STUDIO SETTINGS
export async function getSettings(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from('studio_settings')
      .select('*')
      .eq('id', 1)
      .single();

    if (error) throw error;

    return res.json({
      success: true,
      data
    });

  } catch (error) {
    next(error);
  }
}

// UPDATE STUDIO SETTINGS
export async function updateSettings(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from('studio_settings')
      .update(req.body)
      .eq('id', 1)
      .select()
      .single();

    if (error) throw error;

    await writeAudit(
      req,
      'SETTINGS_UPDATED',
      'studio_settings',
      1,
      {
        fields: Object.keys(req.body)
      }
    );

    return res.json({
      success: true,
      message: 'Studio settings updated successfully',
      data
    });

  } catch (error) {
    next(error);
  }
}

// LIST STAFF
export async function getStaff(req, res, next) {
  try {
    const result = managementListSchema.safeParse(req.query);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination'
      });
    }

    const { page, limit } = result.data;

    const { data, error, count } = await supabaseAdmin
      .from('profiles')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(
        (page - 1) * limit,
        page * limit - 1
      );

    if (error) throw error;

    const staff = await Promise.all(
      data.map(async profile => {
        const { data: authData, error: authError } =
          await supabaseAdmin.auth.admin.getUserById(
            profile.id
          );

        if (authError) throw authError;

        return {
          ...profile,
          email: authData.user?.email || null
        };
      })
    );

    return res.json({
      success: true,
      data: staff,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil((count || 0) / limit)
      }
    });

  } catch (error) {
    next(error);
  }
}

// CREATE STAFF ACCOUNT
export async function createStaff(req, res, next) {
  try {
    const {
      full_name,
      email,
      password,
      role
    } = req.body;

    const { data: authData, error: authError } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true
      });

    if (authError) {
      if (authError.code === 'email_exists') {
        return res.status(409).json({
          success: false,
          message: 'Email already registered'
        });
      }

      throw authError;
    }

    const userId = authData.user.id;

    const { data, error } = await supabaseAdmin
      .from('profiles')
      .insert({
        id: userId,
        full_name,
        role,
        is_active: true
      })
      .select()
      .single();

    if (error) {
      const { error: cleanupError } =
        await supabaseAdmin.auth.admin.deleteUser(userId);

      if (cleanupError) {
        req.log?.error(
          { userId, err: cleanupError },
          'Staff account cleanup failed'
        );
      }

      throw error;
    }

    await writeAudit(
      req,
      'STAFF_CREATED',
      'profiles',
      userId,
      { role }
    );

    return res.status(201).json({
      success: true,
      message: 'Staff account created successfully',
      data: {
        ...data,
        email
      }
    });

  } catch (error) {
    next(error);
  }
}

// UPDATE STAFF ACCOUNT
export async function updateStaff(req, res, next) {
  try {
    const userId = req.params.id;

    if (userId === req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Cannot modify your own account here'
      });
    }

    const { data, error } = await supabaseAdmin
      .from('profiles')
      .update(req.body)
      .eq('id', userId)
      .neq('role', 'admin')
      .select()
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({
        success: false,
        message: 'Editable staff account not found'
      });
    }

    await writeAudit(
      req,
      'STAFF_UPDATED',
      'profiles',
      userId,
      {
        fields: Object.keys(req.body),
        changes: req.body
      }
    );

    return res.json({
      success: true,
      message: 'Staff account updated successfully',
      data
    });

  } catch (error) {
    next(error);
  }
}

// AUDIT LOGS AND CENTRAL TRASH
async function getManagementRecords(req, res, next, table) {
  try {
    const result = managementListSchema.safeParse(req.query);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid filters'
      });
    }

    const {
      page,
      limit,
      action,
      entity_type
    } = result.data;

    let query = supabaseAdmin
      .from(table)
      .select('*', { count: 'exact' });

    if (entity_type) {
      query = query.eq('entity_type', entity_type);
    }

    if (table === 'audit_logs' && action) {
      query = query.eq('action', action);
    }

    query = query.order(
      table === 'audit_logs'
        ? 'created_at'
        : 'deleted_at',
      { ascending: false }
    );

    if (table === 'studio_trash') {
      query = query.order('entity_type');
    }

    const { data, error, count } = await query
      .order('id')
      .range(
        (page - 1) * limit,
        page * limit - 1
      );

    if (error) throw error;

    return res.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil((count || 0) / limit)
      }
    });

  } catch (error) {
    next(error);
  }
}

export function getAuditLogs(req, res, next) {
  return getManagementRecords(
    req, res, next, 'audit_logs'
  );
}

export function getTrash(req, res, next) {
  return getManagementRecords(
    req, res, next, 'studio_trash'
  );
}