async function expectJsonStatus(response, expectedStatus, operation) {
  const text = await response.text();
  const contentType = response.headers()['content-type'] || '';

  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(
      `${operation}: expected JSON HTTP ${expectedStatus}, received HTTP ${response.status()} `
      + `(${contentType || 'no content type'}): ${text.slice(0, 300)}`,
    );
  }

  let body;
  try {
    body = JSON.parse(text);
  } catch (error) {
    throw new Error(`${operation}: response is not valid JSON: ${text.slice(0, 300)}`, { cause: error });
  }

  if (response.status() !== expectedStatus) {
    throw new Error(
      `${operation}: expected HTTP ${expectedStatus}, received HTTP ${response.status()}: `
      + JSON.stringify(body).slice(0, 500),
    );
  }

  return body;
}

module.exports = { expectJsonStatus };
