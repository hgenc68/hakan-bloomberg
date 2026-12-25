// Lightweight adapter allowing Vercel-style (req, res) handlers to run natively on Netlify Functions v2

export async function runVercelHandler(handler, request) {
  const url = new URL(request.url);
  const query = {};
  for (const [k, v] of url.searchParams.entries()) {
    query[k] = v;
  }

  const headersObj = {};
  request.headers.forEach((value, key) => {
    headersObj[key.toLowerCase()] = value;
  });

  let body = undefined;
  if (request.method !== 'GET' && request.method !== 'HEAD' && request.method !== 'OPTIONS') {
    const rawText = await request.text().catch(() => '');
    if (rawText) {
      try {
        body = JSON.parse(rawText);
      } catch {
        body = rawText;
      }
    }
  }

  const req = {
    method: request.method,
    url: url.pathname + url.search,
    query,
    headers: headersObj,
    body
  };

  let statusCode = 200;
  const responseHeaders = new Headers();
  let responseBody = '';
  let ended = false;

  const res = {
    setHeader(key, value) {
      if (value !== undefined && value !== null) {
        responseHeaders.set(String(key), String(value));
      }
      return res;
    },
    getHeader(key) {
      return responseHeaders.get(String(key));
    },
    status(code) {
      statusCode = Number(code) || 200;
      return res;
    },
    json(payload) {
      if (!responseHeaders.has('content-type')) {
        responseHeaders.set('content-type', 'application/json; charset=utf-8');
      }
      responseBody = JSON.stringify(payload);
      ended = true;
      return res;
    },
    send(payload) {
      if (typeof payload === 'object' && payload !== null) {
        return res.json(payload);
      }
      responseBody = payload == null ? '' : String(payload);
      ended = true;
      return res;
    },
    end(payload) {
      if (payload !== undefined && !ended) {
        responseBody = typeof payload === 'string' ? payload : String(payload);
      }
      ended = true;
      return res;
    }
  };

  try {
    await handler(req, res);
  } catch (err) {
    statusCode = 500;
    responseHeaders.set('content-type', 'application/json; charset=utf-8');
    responseBody = JSON.stringify({ status: 'error', message: err?.message || 'Internal Server Error' });
  }

  return new Response(responseBody, {
    status: statusCode,
    headers: responseHeaders
  });
}
