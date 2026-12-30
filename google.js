// google.js: entrar com o Google. Por enquanto é só um teste do login:
// nada do app é enviado para o Google.

// Identifica o app para o Google. É público, não é senha.
// A "chave secreta do cliente" nunca deve ser colocada aqui.
const ID_CLIENTE_GOOGLE = '444782010177-krl01r9u6jr170tqhltv1d9a1i4a65mr.apps.googleusercontent.com';

// Permissão mínima: o app só enxerga os arquivos que ele mesmo criar no Drive.
const PERMISSAO_GOOGLE = 'https://www.googleapis.com/auth/drive.file';

let carregandoGoogle = null;

// O programa do Google só é baixado quando a pessoa abre as Configurações.
function carregarGoogle() {
  if (!carregandoGoogle) {
    carregandoGoogle = new Promise((pronto, falhar) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.onload = pronto;
      script.onerror = () => {
        carregandoGoogle = null; // permite tentar de novo
        script.remove();
        falhar(new Error('sem conexão'));
      };
      document.head.append(script);
    });
  }
  return carregandoGoogle;
}

function abertoPelaTelaDeInicio() {
  return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
}

function configGoogle() {
  const semEndereco = !location.protocol.startsWith('http');
  const resultado = criar('p', { role: 'status' });
  const entrar = botao('Entrar com o Google', 'principal', () => pedirLogin(resultado));
  const c = cartao('Google (teste)', null,
    criar('p', { texto: 'Aqui testamos só o login. Seus dados continuam apenas neste aparelho.' }),
    criar('p', { classe: 'detalhe', texto: 'Aberto pela tela de início: ' + (abertoPelaTelaDeInicio() ? 'sim' : 'não') }),
    entrar, resultado);

  if (!ID_CLIENTE_GOOGLE || semEndereco) {
    entrar.disabled = true;
    resultado.textContent = 'O login ainda não foi configurado.';
    return c;
  }
  // O botão só libera com tudo carregado: a janela precisa abrir na hora do toque.
  entrar.disabled = true;
  resultado.textContent = 'Preparando...';
  carregarGoogle().then(() => {
    entrar.disabled = false;
    resultado.textContent = '';
  }).catch(() => {
    resultado.textContent = 'Sem conexão com o Google agora. O resto do app funciona normalmente. ' +
      'Para tentar de novo, saia das Configurações e volte.';
  });
  return c;
}

function pedirLogin(resultado) {
  const erros = {
    popup_failed_to_open: 'A janela do Google não abriu.',
    popup_closed: 'A janela do Google foi fechada antes de terminar.',
    access_denied: 'A permissão não foi dada.'
  };
  const mostrarErro = codigo => {
    resultado.textContent = (erros[codigo] || 'Não deu certo.') + ' (código: ' + codigo + ')';
  };
  resultado.textContent = 'Esperando a janela do Google...';
  try {
    google.accounts.oauth2.initTokenClient({
      client_id: ID_CLIENTE_GOOGLE,
      scope: PERMISSAO_GOOGLE,
      callback: resposta => {
        if (resposta.error) mostrarErro(resposta.error);
        else if (!google.accounts.oauth2.hasGrantedAllScopes(resposta, PERMISSAO_GOOGLE)) {
          resultado.textContent = 'Você entrou, mas faltou marcar a permissão do Drive. Tente de novo e marque a caixinha.';
        } else conferirConta(resposta.access_token, resultado);
      },
      error_callback: erro => mostrarErro(erro.type)
    }).requestAccessToken();
  } catch (erro) {
    mostrarErro('erro_ao_abrir');
  }
}

// Pergunta ao Drive de quem é a conta, para provar que o acesso funciona.
// A autorização é usada só aqui e não fica guardada.
async function conferirConta(autorizacao, resultado) {
  resultado.textContent = 'Conferindo o acesso ao Drive...';
  try {
    const resposta = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)', {
      headers: { Authorization: 'Bearer ' + autorizacao }
    });
    if (!resposta.ok) {
      resultado.textContent = 'O login funcionou, mas o Drive não respondeu (código: ' + resposta.status + ').' +
        (resposta.status === 403 ? ' Confira se a Google Drive API foi ativada.' : '');
      return;
    }
    const { user } = await resposta.json();
    const agora = new Date();
    resultado.textContent = 'Funcionou! Conta: ' + (user.emailAddress || user.displayName) +
      ', às ' + horaCurta(doisDigitos(agora.getHours()) + ':' + doisDigitos(agora.getMinutes())) + '.';
  } catch (erro) {
    resultado.textContent = 'O login funcionou, mas a conexão com o Drive falhou. Tente de novo.';
  }
}
