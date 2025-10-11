async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res.json();
}

document.getElementById('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('regEmail').value;
  const password = document.getElementById('regPass').value;
  const out = document.getElementById('registerResult');
  out.textContent = 'Enviando...';
  try {
    const data = await postJson('http://localhost:3000/api/register', { email, password });
    if (data.error) {
      out.innerHTML = `<div class="err">${data.error}</div>`;
    } else {
      let txt = `<div class="ok">${data.message}</div>`;
      if (data.previewUrl) {
        txt += `<div>Preview (dev): <a href="${data.previewUrl}" target="_blank">abrir email</a></div>`;
      }
      out.innerHTML = txt;
      document.getElementById('verEmail').value = email;
    }
  } catch (err) {
    out.innerHTML = `<div class="err">Erro ao enviar: ${err.message}</div>`;
  }
});

document.getElementById('verifyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('verEmail').value;
  const code = document.getElementById('verCode').value;
  const out = document.getElementById('verifyResult');
  out.textContent = 'Verificando...';
  try {
    const data = await postJson('http://localhost:3000/api/verify', { email, code });
    if (data.error) {
      out.innerHTML = `<div class="err">${data.error}</div>`;
    } else {
      out.innerHTML = `<div class="ok">${data.message}</div>`;
    }
  } catch (err) {
    out.innerHTML = `<div class="err">Erro: ${err.message}</div>`;
  }
});
