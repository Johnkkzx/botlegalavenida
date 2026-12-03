'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { CONFIG } = require('../config');
const { buildNickname, getTargetRoleIds, getManagedRoleIds } = require('../src/domain');

test('PMERJ usa patente e Nome de Guerra no nickname', () => {
  assert.equal(buildNickname({ corporationKey: 'PMERJ', rank: 'Capitão PM', unit: '41° BPM', name: 'João' }), 'Capitão PM. João');
});

test('PCERJ acrescenta sigla da unidade, exceto na 32° DP', () => {
  assert.equal(buildNickname({ corporationKey: 'PCERJ', rank: 'Delegado de Polícia', unit: 'DRE', name: 'João' }), 'Delegado DRE. João');
  assert.equal(buildNickname({ corporationKey: 'PCERJ', rank: 'Delegado de Polícia', unit: '32° DP', name: 'João' }), 'Delegado. João');
});

test('CBMERJ mantém a patente BM no nickname', () => {
  assert.equal(buildNickname({ corporationKey: 'CBMERJ', rank: 'Coronel BM', unit: '1° GBM', name: 'João' }), 'Coronel BM. João');
});

test('Receita Federal e Detran usam prefixos fixos', () => {
  assert.equal(buildNickname({ corporationKey: 'RECEITA', unit: 'RECEITA FEDERAL', name: 'João' }), 'Receita Federal. João');
  assert.equal(buildNickname({ corporationKey: 'DETRAN', unit: 'DETRAN RJ', name: 'João' }), 'Detran. João');
});

test('nickname nunca ultrapassa o limite de 32 caracteres', () => {
  const nickname = buildNickname({ corporationKey: 'PF', rank: 'Papiloscopista Policial Federal', unit: 'FEDERAL', name: 'NomeDeGuerraMuitoLongo' });
  assert.ok(Array.from(nickname).length <= 32);
});

test('atribuição inclui cargo geral e não duplica cargo de corporação/unidade', () => {
  const roles = getTargetRoleIds('PRF', 'RODOVIÁRIA FEDERAL');
  assert.equal(roles[0], CONFIG.GENERAL_ROLE_ID);
  assert.equal(roles.length, 2);
});

test('Receita Federal recebe somente o cargo geral até existir um cargo próprio', () => {
  assert.deepEqual(getTargetRoleIds('RECEITA', 'RECEITA FEDERAL'), [CONFIG.GENERAL_ROLE_ID]);
});

test('cargos gerenciados não incluem o cargo geral', () => {
  assert.ok(!getManagedRoleIds().includes(CONFIG.GENERAL_ROLE_ID));
});

test('IDs configurados correspondem ao servidor e aos canais informados', () => {
  assert.equal(CONFIG.GUILD_ID, '1577187440416792650');
  assert.equal(CONFIG.PANEL_CHANNEL_ID, '1577187445726773278');
  assert.equal(CONFIG.APPROVAL_CHANNEL_ID, '1577187444955291826');
  assert.equal(CONFIG.LOG_CHANNEL_ID, '1577187445428981851');
  assert.equal(CONFIG.AUTHORIZED_ROLE_ID, '1578137541604020275');
});

test('unidades compartilhadas da PCERJ usam o cargo informado', () => {
  const roles = getTargetRoleIds('PCERJ', 'DRE');
  assert.deepEqual(roles, [CONFIG.GENERAL_ROLE_ID, '1577187440416792652', '1577187440416792656']);
});
