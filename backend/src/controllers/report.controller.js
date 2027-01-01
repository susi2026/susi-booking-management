import {
  supabaseAdmin
} from '../database/supabase.js';

import {
  reportFilterSchema,
  financialReportSchema
} from '../validators/report.validator.js';

function invalidFilters(res) {
  return res.status(400).json({
    success: false,
    message: 'Invalid report filters'
  });
}

function paginatedResponse(
  res,
  data,
  count,
  page,
  limit
) {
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
}

// DASHBOARD SUMMARY
export async function getDashboard(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin.rpc(
      'get_studio_dashboard'
    );

    if (error) throw error;

    return res.json({
      success: true,
      data
    });

  } catch (error) {
    next(error);
  }
}

// FINANCIAL REPORT
export async function getFinancialReport(req, res, next) {
  try {
    const result = financialReportSchema.safeParse(
      req.query
    );

    if (!result.success) {
      return invalidFilters(res);
    }

    const { from, to } = result.data;

    const { data, error } = await supabaseAdmin.rpc(
      'get_studio_financial_report',
      {
        p_from: from,
        p_to: to
      }
    );

    if (error) throw error;

    return res.json({
      success: true,
      data
    });

  } catch (error) {
    next(error);
  }
}

// BOOKING REPORT
export async function getBookingReport(req, res, next) {
  try {
    const result = reportFilterSchema.safeParse(
      req.query
    );

    if (!result.success) {
      return invalidFilters(res);
    }

    const {
      from,
      to,
      booking_type,
      status,
      payment_status,
      page,
      limit
    } = result.data;

    let query = supabaseAdmin
      .from('studio_booking_report')
      .select('*', { count: 'exact' });

    if (from) {
      query = query.gte('booking_date', from);
    }

    if (to) {
      query = query.lte('booking_date', to);
    }

    if (booking_type) {
      query = query.eq('booking_type', booking_type);
    }

    if (status) {
      query = query.eq('status', status);
    }

    if (payment_status) {
      query = query.eq('payment_status', payment_status);
    }

    const { data, error, count } = await query
      .order('booking_date', { ascending: false })
      .order('booking_type', { ascending: true })
      .order('id', { ascending: true })
      .range(
        (page - 1) * limit,
        page * limit - 1
      );

    if (error) throw error;

    return paginatedResponse(
      res, data, count, page, limit
    );

  } catch (error) {
    next(error);
  }
}

// PAYMENT REPORT
export async function getPaymentReport(req, res, next) {
  try {
    const result = reportFilterSchema.safeParse(
      req.query
    );

    if (!result.success) {
      return invalidFilters(res);
    }

    const {
      from,
      to,
      booking_type,
      payment_method,
      page,
      limit
    } = result.data;

    let query = supabaseAdmin
      .from('studio_payment_report')
      .select('*', { count: 'exact' });

    if (from) {
      query = query.gte('payment_date', from);
    }

    if (to) {
      query = query.lte('payment_date', to);
    }

    if (booking_type) {
      query = query.eq('booking_type', booking_type);
    }

    if (payment_method) {
      query = query.eq('payment_method', payment_method);
    }

    const { data, error, count } = await query
      .order('payment_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('booking_type', { ascending: true })
      .order('id', { ascending: true })
      .range(
        (page - 1) * limit,
        page * limit - 1
      );

    if (error) throw error;

    return paginatedResponse(
      res, data, count, page, limit
    );

  } catch (error) {
    next(error);
  }
}

// OUTSTANDING BALANCES
export async function getOutstandingReport(req, res, next) {
  try {
    const result = reportFilterSchema.safeParse(
      req.query
    );

    if (!result.success) {
      return invalidFilters(res);
    }

    const {
      from,
      to,
      booking_type,
      page,
      limit
    } = result.data;

    let query = supabaseAdmin
      .from('studio_booking_report')
      .select('*', { count: 'exact' })
      .gt('balance_amount', 0)
      .neq('status', 'Cancelled');

    if (from) {
      query = query.gte('booking_date', from);
    }

    if (to) {
      query = query.lte('booking_date', to);
    }

    if (booking_type) {
      query = query.eq('booking_type', booking_type);
    }

    const { data, error, count } = await query
      .order('balance_amount', { ascending: false })
      .order('booking_type', { ascending: true })
      .order('id', { ascending: true })
      .range(
        (page - 1) * limit,
        page * limit - 1
      );

    if (error) throw error;

    return paginatedResponse(
      res, data, count, page, limit
    );

  } catch (error) {
    next(error);
  }
}

// COMBINED CALENDAR
export async function getCalendarReport(req, res, next) {
  try {
    const result = reportFilterSchema.safeParse(
      req.query
    );

    if (!result.success) {
      return invalidFilters(res);
    }

    const {
      from,
      to,
      booking_type,
      status,
      page,
      limit
    } = result.data;

    let query = supabaseAdmin
      .from('studio_calendar_report')
      .select('*', { count: 'exact' });

    if (from) {
      query = query.gte('event_date', from);
    }

    if (to) {
      query = query.lte('event_date', to);
    }

    if (booking_type) {
      query = query.eq('booking_type', booking_type);
    }

    if (status) {
      query = query.eq('status', status);
    }

    const { data, error, count } = await query
      .order('event_date', { ascending: true })
      .order('start_time', { ascending: true })
      .order('booking_type', { ascending: true })
      .order('id', { ascending: true })
      .range(
        (page - 1) * limit,
        page * limit - 1
      );

    if (error) throw error;

    return paginatedResponse(
      res, data, count, page, limit
    );

  } catch (error) {
    next(error);
  }
}