import { randomUUID } from 'node:crypto';

import {
  supabaseAdmin
} from '../database/supabase.js';

import {
  miniBookingListSchema
} from '../validators/mini-booking.validator.js';

const TABLE = 'mini_bookings';

function generateReference() {
  const year = new Intl.DateTimeFormat('en', {
    year: 'numeric',
    timeZone: 'Asia/Colombo'
  }).format(new Date());

  const suffix = randomUUID()
    .replace(/-/g, '')
    .slice(0, 12)
    .toUpperCase();

  return `MB-${year}-${suffix}`;
}

function notFound(res) {
  return res.status(404).json({
    success: false,
    message: 'Mini booking not found'
  });
}

function handleError(error, res, next) {
  if (error.code === '22023') {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  if (error.code === '23514') {
    return res.status(400).json({
      success: false,
      message: 'Invalid booking time, status or amount'
    });
  }

  if (error.code === '23505') {
    return res.status(409).json({
      success: false,
      message: 'Booking reference already exists'
    });
  }

  if (error.code === '23503') {
    return res.status(409).json({
      success: false,
      message: 'Invalid related record'
    });
  }

  return next(error);
}

// CREATE MINI BOOKING
export async function createMiniBooking(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin.rpc(
      'studio_create_mini_with_team',
      {
        p_data: {
          ...req.body,
          ref: generateReference()
        }
      }
    );

    if (error) throw error;

    return res.status(201).json({
      success: true,
      message: 'Mini booking created successfully',
      data
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}

// LIST MINI BOOKINGS
export async function getMiniBookings(req, res, next) {
  try {
    const result = miniBookingListSchema.safeParse(req.query);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid mini booking filters'
      });
    }

    const {
      customer_id,
      mini_event_id,
      status,
      from,
      to,
      search,
      page,
      limit
    } = result.data;

    let query = supabaseAdmin
      .from(TABLE)
      .select('*', { count: 'exact' })
      .is('deleted_at', null);

    if (customer_id) {
      query = query.eq('customer_id', customer_id);
    }

    if (mini_event_id) {
      query = query.eq('mini_event_id', mini_event_id);
    }

    if (status) {
      query = query.eq('status', status);
    }

    if (from) {
      query = query.gte('event_date', from);
    }

    if (to) {
      query = query.lte('event_date', to);
    }

    if (search) {
      const safeSearch = search
        .replace(/[(),."\\%_*]/g, ' ')
        .trim();

      if (safeSearch) {
        query = query.or(
          `ref.ilike.%${safeSearch}%,` +
          `customer_snapshot->>name.ilike.%${safeSearch}%`
        );
      }
    }

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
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
    return handleError(error, res, next);
  }
}

// GET SINGLE MINI BOOKING
export async function getMiniBooking(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('*')
      .eq('id', req.params.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    const { data: balance, error: balanceError } =
      await supabaseAdmin
        .from('mini_booking_balances')
        .select('*')
        .eq('mini_booking_id', req.params.id)
        .maybeSingle();

    if (balanceError) throw balanceError;

    return res.json({
      success: true,
      data: {
        ...data,
        balance
      }
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}

// UPDATE MINI BOOKING
export async function updateMiniBooking(req, res, next) {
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
      message: 'Mini booking updated successfully',
      data
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}

// UPDATE STATUS
export async function updateMiniBookingStatus(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update({
        status: req.body.status
      })
      .eq('id', req.params.id)
      .is('deleted_at', null)
      .select()
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    return res.json({
      success: true,
      message: 'Mini booking status updated successfully',
      data
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}

// CANCEL MINI BOOKING
export async function cancelMiniBooking(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update({
        status: 'Cancelled'
      })
      .eq('id', req.params.id)
      .is('deleted_at', null)
      .select()
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    return res.json({
      success: true,
      message: 'Mini booking cancelled successfully',
      data
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}