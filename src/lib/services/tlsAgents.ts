/**
 * Agentes HTTPS customizados para servidores com cadeia de certificados incompleta.
 * O servidor INEA (alertadecheias.inea.rj.gov.br) envia apenas o certificado folha
 * sem o intermediário Sectigo, causando falha de validação em Node.js >=18.
 * Solução: desabilitar rejectUnauthorized apenas para esse host específico.
 */
import https from 'https';

let ineaAgent: https.Agent | null = null;

export function getIneaAgent(): https.Agent {
  if (!ineaAgent) {
    ineaAgent = new https.Agent({
      rejectUnauthorized: false, // INEA não envia certificado intermediário
      keepAlive: true,
      timeout: 15000,
    });
  }
  return ineaAgent;
}
