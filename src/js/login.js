import { DITTA } from "./config.js"
import { avviso, configurazionePronta, mostraConfigurazione, registraProfilo, spiegaErrore, supabase } from "./comune.js"
import { preparaAggiornamenti } from "./aggiornamenti.js"

const nome = document.querySelector("#nome-ditta")
if (nome) nome.textContent = DITTA.nome

if (!configurazionePronta()) {
  mostraConfigurazione()
} else {
  const { data } = await supabase.auth.getSession()
  if (data.session) location.href = "agenda.html"
  else preparaAggiornamenti()

  document.querySelector("#modulo").addEventListener("submit", async (evento) => {
    evento.preventDefault()
    const bottone = evento.submitter
    bottone.disabled = true
    avviso("")
    const { data, error } = await supabase.auth.signInWithPassword({
      email: document.querySelector("#email").value.trim(),
      password: document.querySelector("#password").value
    })
    bottone.disabled = false
    if (error) {
      avviso(spiegaErrore(error), "errore")
      return
    }
    await registraProfilo(data.session)
    location.href = "agenda.html"
  })
}
