'use strict';

const { CONFIG, CORPORATIONS } = require('../config');

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function getManagedRoleIds() {
  const ids = [];
  for (const corporation of Object.values(CORPORATIONS)) {
    if (corporation.roleId) ids.push(corporation.roleId);
    for (const unit of corporation.units) {
      if (unit.roleId) ids.push(unit.roleId);
    }
  }
  return unique(ids).filter((id) => id !== CONFIG.GENERAL_ROLE_ID);
}

function getTargetRoleIds(corporationKey, unitLabel) {
  const corporation = CORPORATIONS[corporationKey];
  if (!corporation) throw new Error('Corporação inválida.');

  const unit = corporation.units.find((item) => item.label === unitLabel);
  if (!unit) throw new Error('Unidade inválida para a corporação selecionada.');

  return unique([
    CONFIG.GENERAL_ROLE_ID,
    corporation.roleId,
    unit.roleId,
  ]);
}

function getNicknameTitle({ corporationKey, rank, unit }) {
  const corporation = CORPORATIONS[corporationKey];
  if (!corporation) throw new Error('Corporação inválida.');

  if (corporation.nicknameMode === 'fixed-receita') return 'Receita Federal';
  if (corporation.nicknameMode === 'fixed-detran') return 'Detran';

  if (!rank || !corporation.ranks.includes(rank)) {
    throw new Error('Patente inválida para a corporação selecionada.');
  }

  if (corporation.nicknameMode === 'pc') {
    const base = rank === 'Delegado de Polícia' ? 'Delegado' : rank;
    return unit === '32° DP' ? base : `${base} ${unit}`;
  }

  return rank;
}

function buildNickname({ corporationKey, rank, unit, name }) {
  const title = getNicknameTitle({ corporationKey, rank, unit });
  let prefix = `${title}. `;

  // O Discord limita apelidos a 32 caracteres. Abrevia somente títulos que,
  // por si só, não deixam espaço para o Nome de Guerra.
  if (Array.from(prefix).length >= 32) {
    const abbreviations = {
      'Papiloscopista Policial Federal': 'Papiloscopista PF',
      'Delegado de Polícia Federal': 'Delegado PF',
      'Perito Criminal Federal': 'Perito Criminal PF',
      'Agente de Polícia Federal': 'Agente PF',
      'Escrivão de Polícia Federal': 'Escrivão PF',
    };
    prefix = `${abbreviations[title] || title.slice(0, 28)}. `;
  }

  const available = Math.max(0, 32 - Array.from(prefix).length);
  const shortenedName = Array.from(String(name || '').trim()).slice(0, available).join('');
  return `${prefix}${shortenedName}`;
}

module.exports = {
  CORPORATIONS,
  getManagedRoleIds,
  getTargetRoleIds,
  getNicknameTitle,
  buildNickname,
};
