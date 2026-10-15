const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { getSupabaseClient, jsonResponse } = require('./db');
const { logAuditEvent, checkRateLimit, resetRateLimit } = require('./audit');

function verifyTokenFromHeader(headers) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return null;
  }

  const authHeader = (headers && (headers.authorization || headers.Authorization)) || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();

  if (!token) {
    return null;
  }

  try {
    return jwt.verify(token, secret);
  } catch (err) {
    return null;
  }
}

exports.verifyTokenFromHeader = verifyTokenFromHeader;

async function handleLogin(body, secret, clientIp = 'unknown') {
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (!email || !password) {
    return jsonResponse(422, { success: false, message: 'Email and password are required.' });
  }

  // Rate limiting by IP and email to prevent brute-force attacks
  const rateLimitKey = `login:${clientIp}:${email}`;
  const rateCheck = checkRateLimit(rateLimitKey, 5, 60000); // 5 attempts per minute
  if (!rateCheck.allowed) {
    await logAuditEvent({
      action: 'login_rate_limited',
      entity: 'auth',
      details: { email, ip: clientIp, retryAfter: rateCheck.retryAfter },
      status: 'blocked'
    });
    return jsonResponse(429, {
      success: false,
      message: `Too many login attempts. Please wait ${rateCheck.retryAfter} seconds before trying again.`
    });
  }

  const client = getSupabaseClient();
  const { data: users, error } = await client
    .from('users')
    .select('id, name, email, password_hash, role, is_active')
    .ilike('email', email)
    .limit(1);

  if (error) {
    throw new Error(error.message);
  }

  const user = users && users.length > 0 ? users[0] : null;

  if (!user || !user.is_active) {
    await logAuditEvent({
      action: 'login_failed',
      entity: 'auth',
      details: { email, reason: !user ? 'user_not_found' : 'account_disabled' },
      ip: clientIp,
      status: 'failed'
    });
    return jsonResponse(401, { success: false, message: 'Invalid email, password, or disabled account.' });
  }

  let passwordValid = false;
  const hash = String(user.password_hash || '');

  if (hash.startsWith('$2y$') || hash.startsWith('$2a$') || hash.startsWith('$2b$')) {
    const normalizedHash = hash.replace(/^\$2y\$/, '$2a$');
    passwordValid = await bcrypt.compare(password, normalizedHash);
  }

  if (!passwordValid) {
    await logAuditEvent({
      userId: user.id,
      action: 'login_failed_password',
      entity: 'auth',
      details: { email },
      ip: clientIp,
      status: 'failed'
    });
    return jsonResponse(401, { success: false, message: 'Invalid email, password, or disabled account.' });
  }

  // Successful login: reset rate limit counter
  resetRateLimit(rateLimitKey);

  await logAuditEvent({
    userId: user.id,
    action: 'login_success',
    entity: 'auth',
    details: { email, role: user.role },
    ip: clientIp,
    status: 'success'
  });

  await client
    .from('users')
    .update({ last_login_at: new Date().toISOString() })
    .eq('id', user.id);

  const userPayload = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };

  const token = jwt.sign(userPayload, secret, { expiresIn: '24h' });

  return jsonResponse(200, {
    success: true,
    message: 'Login successful.',
    token,
    user: userPayload
  });
}

async function handleRegister(body, secret, clientIp = 'unknown') {
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const confirmPassword = String(body.confirm_password || body.confirmPassword || '');
  const phone = String(body.phone || '').trim();
  const storeName = String(body.store_name || body.storeName || '').trim();

  if (!name) {
    return jsonResponse(422, { success: false, message: 'Full name is required.' });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) {
    return jsonResponse(422, { success: false, message: 'A valid email address is required.' });
  }

  if (!password || password.length < 8) {
    return jsonResponse(422, { success: false, message: 'Password must be at least 8 characters long.' });
  }

  if (confirmPassword && password !== confirmPassword) {
    return jsonResponse(422, { success: false, message: 'Password confirmation does not match.' });
  }

  // Rate limit registration requests: 5 attempts per 5 minutes per IP
  const rateLimitKey = `register:${clientIp}`;
  const rateCheck = checkRateLimit(rateLimitKey, 5, 300000);
  if (!rateCheck.allowed) {
    return jsonResponse(429, {
      success: false,
      message: `Too many registration attempts. Please wait ${rateCheck.retryAfter} seconds before trying again.`
    });
  }

  const client = getSupabaseClient();
  const { data: existingUsers, error: checkError } = await client
    .from('users')
    .select('id')
    .ilike('email', email)
    .limit(1);

  if (checkError) {
    throw new Error(checkError.message);
  }

  if (existingUsers && existingUsers.length > 0) {
    return jsonResponse(409, {
      success: false,
      message: 'An account with this email address already exists. Please sign in instead.'
    });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  // Securely insert new user with merchant 'admin' role (never super_admin)
  const { data: newUser, error: insertError } = await client
    .from('users')
    .insert({
      name,
      email,
      password_hash: passwordHash,
      role: 'admin',
      is_active: true
    })
    .select('id, name, email, role, is_active')
    .single();

  if (insertError) {
    throw new Error(insertError.message);
  }

  await logAuditEvent({
    userId: newUser.id,
    action: 'user_registered',
    entity: 'auth',
    details: { email, name, phone, storeName },
    ip: clientIp,
    status: 'success'
  });

  const userPayload = {
    id: newUser.id,
    name: newUser.name,
    email: newUser.email,
    role: newUser.role
  };

  const token = jwt.sign(userPayload, secret, { expiresIn: '24h' });

  return jsonResponse(201, {
    success: true,
    message: 'Account created successfully. Welcome to BizzFlow POS!',
    token,
    user: userPayload
  });
}

async function handleForgotPassword(body, clientIp = 'unknown') {
  const email = String(body.email || '').trim().toLowerCase();
  if (!email) {
    return jsonResponse(422, { success: false, message: 'Please enter your email address.' });
  }

  await logAuditEvent({
    action: 'forgot_password_requested',
    entity: 'auth',
    details: { email },
    ip: clientIp,
    status: 'submitted'
  });

  return jsonResponse(200, {
    success: true,
    message: 'If an account exists with this email, password recovery instructions have been sent.'
  });
}

async function handleDemoLogin(secret, clientIp = 'unknown') {
  const demoPayload = {
    id: 999999,
    name: 'BizzFlow Demo User',
    email: 'demo@bizzflowpos.shop',
    role: 'admin',
    is_demo: true
  };

  await logAuditEvent({
    action: 'demo_session_created',
    entity: 'auth',
    details: { ip: clientIp },
    ip: clientIp,
    status: 'success'
  });

  const token = jwt.sign(demoPayload, secret, { expiresIn: '2h' });

  return jsonResponse(200, {
    success: true,
    message: 'Demo session initialized successfully.',
    token,
    user: demoPayload,
    is_demo: true
  });
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(200, { success: true });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return jsonResponse(500, { success: false, message: 'Server auth is not configured.' });
  }

  let body = {};
  if (typeof event.body === 'object' && event.body !== null) {
    body = event.body;
  } else if (typeof event.body === 'string' && event.body.trim()) {
    try {
      body = JSON.parse(event.body);
    } catch (e) {
      return jsonResponse(400, { success: false, message: 'Invalid JSON payload in request body.' });
    }
  }

  const rawPath = String(event.path || '').split('?')[0];
  const params = event.queryStringParameters || {};
  const method = event.httpMethod;
  const headers = event.headers || {};
  const matchedPath = String(headers['x-matched-path'] || headers['x-invoke-path'] || '').toLowerCase();
  const clientIp = headers['x-forwarded-for'] || headers['x-real-ip'] || '127.0.0.1';

  // Delegate Users management
  if (params.route === 'users' || params.action === 'users' || rawPath.includes('/users') || matchedPath.includes('/users')) {
    const users = require('./users');
    return users.handler(event);
  }

  // Health probe
  if (params.route === 'health' || params.action === 'health' || rawPath.endsWith('/health') || matchedPath.endsWith('/health')) {
    return jsonResponse(200, { status: 'ok' });
  }

  try {
    // 1. Demo initialization
    if (method === 'POST' && (rawPath.endsWith('/demo') || body.action === 'demo')) {
      return await handleDemoLogin(secret, clientIp);
    }

    // 2. User registration
    if (method === 'POST' && (rawPath.endsWith('/register') || body.action === 'register')) {
      return await handleRegister(body, secret, clientIp);
    }

    // 3. Forgot password recovery
    if (method === 'POST' && (rawPath.endsWith('/forgot-password') || body.action === 'forgot_password')) {
      return await handleForgotPassword(body, clientIp);
    }

    // 4. Session inspection (GET /auth/me or GET /auth)
    if (method === 'GET' && (rawPath.endsWith('/me') || rawPath.endsWith('/auth'))) {
      const user = verifyTokenFromHeader(event.headers);

      if (!user) {
        return jsonResponse(401, { success: false, message: 'Unauthorized or expired session.' });
      }

      if (user.is_demo) {
        return jsonResponse(200, {
          success: true,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            is_demo: true
          }
        });
      }

      const client = getSupabaseClient();
      const { data: users, error } = await client
        .from('users')
        .select('id, name, email, role, is_active')
        .eq('id', user.id)
        .limit(1);

      if (error) {
        throw new Error(error.message);
      }

      const currentUser = users && users.length > 0 ? users[0] : null;

      if (!currentUser || !currentUser.is_active) {
        return jsonResponse(401, { success: false, message: 'User account disabled or deleted.' });
      }

      return jsonResponse(200, {
        success: true,
        user: {
          id: currentUser.id,
          name: currentUser.name,
          email: currentUser.email,
          role: currentUser.role
        }
      });
    }

    // 5. User logout
    if (method === 'POST' && (rawPath.endsWith('/logout') || body.action === 'logout')) {
      const user = verifyTokenFromHeader(event.headers);
      if (user && !user.is_demo) {
        await logAuditEvent({
          userId: user.id,
          action: 'user_logout',
          entity: 'auth',
          details: { email: user.email },
          ip: clientIp,
          status: 'success'
        });
      }
      return jsonResponse(200, { success: true, message: 'Logged out successfully.' });
    }

    // 6. User login
    if (method === 'POST' && (rawPath.endsWith('/login') || rawPath.endsWith('/auth') || body.action === 'login' || (body.email && body.password))) {
      return await handleLogin(body, secret, clientIp);
    }

    return jsonResponse(404, { success: false, message: 'Auth action not found.' });
  } catch (error) {
    return jsonResponse(500, { success: false, message: error.message || 'Internal authentication error.' });
  }
};
