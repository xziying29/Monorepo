const API_BASE = '/api';

/**
 * 封装 fetch 请求
 * 自动附加 Authorization header，自动处理 JSON
 */
async function fetchApi(url, options = {}) {
  const token = localStorage.getItem('token');

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data.error?.message || '请求失败');
    error.code = data.error?.code;
    error.statusCode = response.status;
    throw error;
  }

  return data;
}

/**
 * 认证相关 API
 */
export const authApi = {
  register(username, email, password) {
    return fetchApi('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password }),
    });
  },

  login(email, password) {
    return fetchApi('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  getMe() {
    return fetchApi('/auth/me');
  },
};

export default fetchApi;
