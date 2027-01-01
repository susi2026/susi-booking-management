import {
  supabaseAdmin
} from '../database/supabase.js';

import {
  paymentTypeSchema,
  paymentListSchema
} from '../validators/payment.validator.js';

const CONFIG = {
  booking: {
    payments: 'booking_payments',
    bookings: 'bookings',
    balances: 'booking_balances',
    foreignKey: 'booking_id'
  },

  mini: {
    payments: 'mini_payments',
    bookings: 'mini_bookings',
    balances: 'mini_booking_balances',
    foreignKey: 'mini_booking_id'
  }
};

function getConfig(type) {
  const result = paymentTypeSchema.safeParse(type);

  return result.success
    ? CONFIG[result.data]
    : null;
}

function invalidType(res) {
  return res.status(400).json({
    success: false,
    message: 'Invalid payment type'
  });
}

function notFound(res, message = 'Payment not found') {
  return res.status(404).json({
    success: false,
    message
  });
}

function handleError(error, res, next) {
  if (
    error.code === '22023' ||
    error.code === '23514' ||
    error.code === '22003'
  ) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  if (error.code === '23505') {
    return res.status(409).json({
      success: false,
      message: 'Duplicate payment or request ID conflict'
    });
  }

  return next(error);
}

// RECORD PAYMENT
export async function createPayment(req, res, next) {
  try {
    const config = getConfig(req.params.type);

    if (!config) return invalidType(res);

    const { data, error } = await supabaseAdmin.rpc(
      'record_studio_payment',
      {
        p_type: req.params.type,
        p_booking_id: req.params.bookingId,
        p_data: req.body,
        p_user_id: req.user.id
      }
    );

    if (error) throw error;

    return res.status(data.replayed ? 200 : 201).json({
      success: true,
      message: data.replayed
        ? 'Payment already recorded'
        : 'Payment recorded successfully',
      data
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}

// LIST PAYMENTS
export async function getPayments(req, res, next) {
  try {
    const config = getConfig(req.params.type);

    if (!config) return invalidType(res);

    const result = paymentListSchema.safeParse(req.query);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment filters'
      });
    }

    const {
      from,
      to,
      payment_method,
      page,
      limit
    } = result.data;

    let query = supabaseAdmin
      .from(config.payments)
      .select('*', { count: 'exact' })
      .is('deleted_at', null);

    if (req.params.bookingId) {
      query = query.eq(
        config.foreignKey,
        req.params.bookingId
      );
    }

    if (from) {
      query = query.gte('payment_date', from);
    }

    if (to) {
      query = query.lte('payment_date', to);
    }

    if (payment_method) {
      query = query.eq(
        'payment_method',
        payment_method
      );
    }

    const { data, error, count } = await query
      .order('payment_date', { ascending: false })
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

// GET BOOKING BALANCE
export async function getBalance(req, res, next) {
  try {
    const config = getConfig(req.params.type);

    if (!config) return invalidType(res);

    const { data, error } = await supabaseAdmin
      .from(config.balances)
      .select('*')
      .eq(
        config.foreignKey,
        req.params.bookingId
      )
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return notFound(res, 'Booking not found');
    }

    return res.json({
      success: true,
      data
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}

// GET SINGLE PAYMENT
export async function getPayment(req, res, next) {
  try {
    const config = getConfig(req.params.type);

    if (!config) return invalidType(res);

    const { data, error } = await supabaseAdmin
      .from(config.payments)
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
    return handleError(error, res, next);
  }
}

// GET RECEIPT DETAILS
export async function getReceipt(req, res, next) {
  try {
    const config = getConfig(req.params.type);

    if (!config) return invalidType(res);

    const { data: payment, error: paymentError } =
      await supabaseAdmin
        .from(config.payments)
        .select('*')
        .eq('id', req.params.id)
        .is('deleted_at', null)
        .maybeSingle();

    if (paymentError) throw paymentError;

    if (!payment) return notFound(res);

    const bookingId = payment[config.foreignKey];

    const { data: booking, error: bookingError } =
      await supabaseAdmin
        .from(config.bookings)
        .select('*')
        .eq('id', bookingId)
        .single();

    if (bookingError) throw bookingError;

    const { data: balance, error: balanceError } =
      await supabaseAdmin
        .from(config.balances)
        .select('*')
        .eq(config.foreignKey, bookingId)
        .maybeSingle();

    if (balanceError) throw balanceError;

    const { data: studio, error: studioError } =
      await supabaseAdmin
        .from('studio_settings')
        .select('name, email, phone, address, currency')
        .eq('id', 1)
        .single();

    if (studioError) throw studioError;

    return res.json({
      success: true,
      data: {
        receipt_number: payment.receipt_number,
        studio,
        payment,

        booking: {
          id: booking.id,
          ref: booking.ref,
          event_date: booking.event_date,
          total_amount: booking.total_amount,
          discount: booking.discount,

          service:
            booking.package_snapshot?.name ||
            booking.event_snapshot?.name ||
            ''
        },

        customer: booking.customer_snapshot,

        current_balance: balance
      }
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}