import {
  supabaseAdmin
} from '../database/supabase.js';

import {
  customerListSchema
} from '../validators/customer.validator.js';

const TABLE = 'customers';

function notFound(res) {
  return res.status(404).json({
    success: false,
    message: 'Customer not found'
  });
}

// GET ALL CUSTOMERS
export async function getCustomers(req, res, next) {
  try {
    const result = customerListSchema.safeParse(req.query);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid search or pagination parameters'
      });
    }

    const { search, page, limit } = result.data;

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabaseAdmin
      .from(TABLE)
      .select('*', { count: 'exact' })
      .is('deleted_at', null);

    if (search) {
      const safeSearch = search
        .replace(/[(),."\\%_*]/g, ' ')
        .trim();

      if (safeSearch) {
        query = query.or(
          `name.ilike.%${safeSearch}%,` +
          `phone.ilike.%${safeSearch}%,` +
          `whatsapp.ilike.%${safeSearch}%,` +
          `email.ilike.%${safeSearch}%`
        );
      }
    }

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to);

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

// GET SINGLE CUSTOMER
export async function getCustomer(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('*')
      .eq('id', req.params.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    return res.json({
      success: true,
      data
    });

  } catch (error) {
    next(error);
  }
}

// CREATE CUSTOMER
export async function createCustomer(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .insert(req.body)
      .select()
      .single();

    if (error) throw error;

    return res.status(201).json({
      success: true,
      message: 'Customer created successfully',
      data
    });

  } catch (error) {
    next(error);
  }
}

// UPDATE CUSTOMER
export async function updateCustomer(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update(req.body)
      .eq('id', req.params.id)
      .is('deleted_at', null)
      .select()
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    return res.json({
      success: true,
      message: 'Customer updated successfully',
      data
    });

  } catch (error) {
    next(error);
  }
}

// SOFT DELETE CUSTOMER
export async function deleteCustomer(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update({
        deleted_at: new Date().toISOString()
      })
      .eq('id', req.params.id)
      .is('deleted_at', null)
      .select('id')
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    return res.json({
      success: true,
      message: 'Customer moved to trash successfully',
      data
    });

  } catch (error) {
    next(error);
  }
}

// GET DELETED CUSTOMERS
export async function getDeletedCustomers(req, res, next) {
  try {
    const result = customerListSchema.safeParse(req.query);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination parameters'
      });
    }

    const { page, limit } = result.data;

    const { data, error, count } = await supabaseAdmin
      .from(TABLE)
      .select('*', { count: 'exact' })
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false })
      .order('id', { ascending: true })
      .range((page - 1) * limit, page * limit - 1);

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

// RESTORE CUSTOMER
export async function restoreCustomer(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update({
        deleted_at: null
      })
      .eq('id', req.params.id)
      .not('deleted_at', 'is', null)
      .select()
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({
        success: false,
        message: 'Deleted customer not found'
      });
    }

    return res.json({
      success: true,
      message: 'Customer restored successfully',
      data
    });

  } catch (error) {
    next(error);
  }
}