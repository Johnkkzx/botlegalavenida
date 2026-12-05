'use strict';

// IDs do servidor novo. Não reutilize IDs de servidores antigos aqui.
const CONFIG = Object.freeze({
  GUILD_ID: '1577187440416792650',
  PANEL_CHANNEL_ID: '1577187445726773278',
  APPROVAL_CHANNEL_ID: '1577187444955291826',
  LOG_CHANNEL_ID: '1577187445428981851',
  AUTHORIZED_ROLE_ID: '1578137541604020275',
  GENERAL_ROLE_ID: '1577187440416792651',
});

const CORPORATIONS = Object.freeze({
  PMERJ: {
    label: 'PMERJ',
    roleId: '1577187440416792653',
    ranks: [
      'Coronel PM',
      'Tenente Coronel PM',
      'Major PM',
      'Capitão PM',
      '1° Tenente PM',
      '2° Tenente PM',
      'Aspirante PM',
      'Sub Tenente PM',
      '1° Sargento PM',
      '2° Sargento PM',
      '3° Sargento PM',
      'Cabo PM',
      'Soldado PM',
    ],
    units: [
      { label: '18° BPM', roleId: '1577187440416792657' },
      { label: 'SEG PRESENTE', roleId: '1578112103535878236' },
      { label: 'BOPE', roleId: '1577187440467382366' },
      { label: 'BPCHQ', roleId: '1577187440416792658' },
      { label: 'BTM', roleId: '1578108163645775942' },
      { label: 'GAM', roleId: '1578109718340305027' },
      { label: 'RECOM', roleId: '1577187440416792659' },
      { label: 'CPP', roleId: '1577187440416792659' },
    ],
    nicknameMode: 'rank',
  },
  PCERJ: {
    label: 'PCERJ',
    roleId: '1577187440416792652',
    ranks: [
      'Delegado de Polícia',
      'Perito Legista',
      'Perito Criminal',
      'Oficial de Polícia Civil',
      'Agente de Polícia',
    ],
    units: [
      { label: '32° DP', roleId: '1577187440416792655' },
      { label: 'DRE', roleId: '1577187440416792656' },
      { label: 'POLINTER', roleId: '1577187440416792656' },
      { label: 'DRACO', roleId: '1577187440416792656' },
      { label: 'DRFA', roleId: '1577187440416792656' },
      { label: 'DRFC', roleId: '1577187440416792656' },
      { label: 'CORE', roleId: '1577187440416792656' },
    ],
    nicknameMode: 'pc',
  },
  CBMERJ: {
    label: 'CBMERJ',
    roleId: '1578114106781733076',
    ranks: [
      'Coronel BM',
      'Tenente Coronel BM',
      'Major BM',
      'Capitão BM',
      '1° Tenente BM',
      '2° Tenente BM',
      'Aspirante BM',
      'Sub Tenente BM',
      '1° Sargento BM',
      '2° Sargento BM',
      '3° Sargento BM',
      'Cabo BM',
      'Soldado BM',
    ],
    units: [
      { label: '24° GBM', roleId: '1578114660891230268' },
    ],
    nicknameMode: 'rank',
  },
  PRF: {
    label: 'PRF',
    roleId: '1577187440467382365',
    ranks: [
      'Chefe de Delegacia',
      'Chefe do Núcleo',
      'Inspetor',
      'Agente Especial',
      'Policial Rodoviário Federal',
    ],
    // A unidade é apenas uma etapa de seleção. Usa o cargo da própria PRF.
    units: [
      { label: 'RODOVIÁRIA FEDERAL', roleId: '1577187440467382365' },
    ],
    nicknameMode: 'rank',
  },
  PF: {
    label: 'PF',
    roleId: '1577187440467382364',
    ranks: [
      'Delegado de Polícia Federal',
      'Perito Criminal Federal',
      'Agente de Polícia Federal',
      'Escrivão de Polícia Federal',
      'Papiloscopista Policial Federal',
    ],
    // A unidade é apenas uma etapa de seleção. Usa o cargo da própria PF.
    units: [
      { label: 'FEDERAL', roleId: '1577187440467382364' },
    ],
    nicknameMode: 'rank',
  },
  RECEITA: {
    label: 'RECEITA FEDERAL',
    roleId: null,
    ranks: [],
    units: [{ label: 'RECEITA FEDERAL', roleId: null }],
    nicknameMode: 'fixed-receita',
  },
  DETRAN: {
    label: 'DETRAN RJ',
    roleId: '1578119387272052867',
    ranks: [],
    units: [{ label: 'DETRAN RJ', roleId: null }],
    nicknameMode: 'fixed-detran',
  },
});

module.exports = { CONFIG, CORPORATIONS };
