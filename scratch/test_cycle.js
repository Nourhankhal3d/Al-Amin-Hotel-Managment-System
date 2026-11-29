const path = require('path');
const http = require('http');

function post(path, data, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(data);
    const req = http.request({
      hostname: 'localhost',
      port: 5000,
      path: '/api/v1' + path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
        'Origin': 'http://localhost:5173',
        ...headers,
      }
    }, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          data: body ? JSON.parse(body) : null
        });
      });
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function testCycle() {
  console.log('\n--- Test 1: First Login ---');
  const res1 = await post('/auth/login', { username: 'omar_night', password: 'Password123' });
  console.log('Login 1 status:', res1.status, res1.data?.staff?.name || res1.data);
  const cookie = res1.headers['set-cookie'] ? res1.headers['set-cookie'][0].split(';')[0] : '';
  const token = res1.data?.access_token;

  console.log('\n--- Test 2: Logout with Bearer token & cookie ---');
  const res2 = await post('/auth/logout', {}, {
    'Cookie': cookie,
    'Authorization': `Bearer ${token}`
  });
  console.log('Logout status:', res2.status, res2.data);

  console.log('\n--- Test 3: Second Login (Immediate Re-login) ---');
  const res3 = await post('/auth/login', { username: 'omar_night', password: 'Password123' });
  console.log('Login 2 status:', res3.status, res3.data?.staff?.name || res3.data);
}
testCycle().catch(console.error);
