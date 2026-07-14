export function getApiErrorMessage(error, fallback = "请求失败，请稍后再试") {
  if (error.response?.data?.message) {
    return error.response.data.message;
  }

  if (error.request) {
    return "无法连接后端服务，请确认后端已启动，并检查 API 地址是否正确";
  }

  return error.message || fallback;
}

