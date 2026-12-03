'use strict';

require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  escapeMarkdown,
} = require('discord.js');

const { CONFIG, CORPORATIONS } = require('./config');
const { getManagedRoleIds, getTargetRoleIds, buildNickname } = require('./src/domain');

const TOKEN = process.env.DISCORD_TOKEN;
if (!TOKEN) {
  console.error('❌ DISCORD_TOKEN não foi definido no arquivo .env.');
  process.exit(1);
}

const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
fs.mkdirSync(DATA_DIR, { recursive: true });

function loadState() {
  if (!fs.existsSync(STATE_FILE)) return { pending: {}, panelMessageId: null };
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    return {
      pending: parsed.pending && typeof parsed.pending === 'object' ? parsed.pending : {},
      panelMessageId: typeof parsed.panelMessageId === 'string' ? parsed.panelMessageId : null,
    };
  } catch (error) {
    console.error('❌ data/state.json está inválido. O bot foi interrompido para não apagar solicitações pendentes.', error);
    process.exit(1);
  }
}

let state = loadState();
const sessions = new Map();
const processing = new Set();

function saveState() {
  const temporary = `${STATE_FILE}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(temporary, STATE_FILE);
}

function normalizeName(value) {
  return String(value || '').replace(/[\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim();
}

function canManage(member) {
  return member.permissions.has(PermissionFlagsBits.Administrator)
    || member.roles.cache.has(CONFIG.AUTHORIZED_ROLE_ID);
}

async function getGuildMember(guild, userId) {
  return guild.members.fetch(userId);
}

async function replyEphemeral(interaction, content) {
  const payload = { content, flags: MessageFlags.Ephemeral };
  if (interaction.deferred || interaction.replied) return interaction.followUp(payload);
  return interaction.reply(payload);
}

async function getTextChannel(guild, channelId, description) {
  const channel = await guild.channels.fetch(channelId);
  if (!channel || !channel.isTextBased() || typeof channel.send !== 'function') {
    throw new Error(`Não encontrei o canal de ${description} (${channelId}) ou ele não aceita mensagens.`);
  }
  return channel;
}

function makeSelect(customId, placeholder, items) {
  const menu = new StringSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder(placeholder)
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(items.map((item) => ({ label: item.label, value: item.value })));
  return new ActionRowBuilder().addComponents(menu);
}

function sessionFor(userId) {
  const session = sessions.get(userId);
  if (!session) return null;
  if (Date.now() - session.createdAt > 30 * 60 * 1000) {
    sessions.delete(userId);
    return null;
  }
  return session;
}

function reviewEmbed(user, data) {
  const corporation = CORPORATIONS[data.corporationKey];
  return new EmbedBuilder()
    .setColor(0x2563eb)
    .setTitle('📋 Revisão do cadastro')
    .setDescription('Confira os dados antes de enviar a solicitação para análise.')
    .addFields(
      { name: 'Usuário', value: `<@${user.id}>`, inline: false },
      { name: 'Nome de Guerra', value: escapeMarkdown(data.name), inline: true },
      { name: 'Corporação', value: corporation.label, inline: true },
      { name: 'Patente', value: data.rank ? escapeMarkdown(data.rank) : 'Não se aplica', inline: true },
      { name: 'Unidade', value: escapeMarkdown(data.unit), inline: true },
    )
    .setThumbnail(user.displayAvatarURL())
    .setFooter({ text: 'A solicitação só será efetivada após aprovação.' });
}

async function publishPanel(interaction) {
  const member = await getGuildMember(interaction.guild, interaction.user.id);
  if (!canManage(member)) {
    return replyEphemeral(interaction, '❌ Apenas administradores do servidor ou membros com o cargo autorizador podem publicar o painel.');
  }

  const panelChannel = await getTextChannel(interaction.guild, CONFIG.PANEL_CHANNEL_ID, 'painel');

  if (state.panelMessageId) {
    const previous = await panelChannel.messages.fetch(state.panelMessageId).catch(() => null);
    if (previous && previous.author.id === interaction.client.user.id) {
      await previous.delete().catch(() => null);
    }
  }

  const embed = new EmbedBuilder()
    .setColor(0x1d4ed8)
    .setTitle('🛡️ SISTEMA DE INCORPORAÇÃO')
    .setDescription(
      'Bem-vindo ao sistema de cadastro das corporações.\n\n' +
      'Clique em **Iniciar Cadastro** para informar seu Nome de Guerra, escolher sua corporação, patente e unidade. ' +
      'Sua solicitação será encaminhada para análise.'
    )
    .addFields({ name: 'Corporações disponíveis', value: 'PMERJ • PCERJ • CBMERJ • PRF • PF • Receita Federal • DETRAN RJ' })
    .setFooter({ text: 'O cadastro será aplicado somente após aprovação.' })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('cadastro_iniciar')
      .setLabel('Iniciar Cadastro')
      .setEmoji('📝')
      .setStyle(ButtonStyle.Primary),
  );

  const message = await panelChannel.send({ embeds: [embed], components: [row] });
  state.panelMessageId = message.id;
  saveState();
  return replyEphemeral(interaction, `✅ Painel publicado em <#${CONFIG.PANEL_CHANNEL_ID}>.`);
}

async function openRegistration(interaction) {
  if (state.pending[interaction.user.id]) {
    return replyEphemeral(interaction, '⏳ Você já possui uma solicitação aguardando decisão. Aguarde a análise antes de enviar outra.');
  }

  const modal = new ModalBuilder()
    .setCustomId('cadastro_modal_nome')
    .setTitle('Cadastro de Incorporação');

  const nameInput = new TextInputBuilder()
    .setCustomId('nome_guerra')
    .setLabel('Nome de Guerra')
    .setPlaceholder('Digite seu Nome de Guerra')
    .setStyle(TextInputStyle.Short)
    .setMinLength(2)
    .setMaxLength(32)
    .setRequired(true);

  modal.addComponents(new ActionRowBuilder().addComponents(nameInput));
  return interaction.showModal(modal);
}

async function showCorporationMenu(interaction, session, isUpdate = false) {
  const items = Object.entries(CORPORATIONS).map(([key, value]) => ({ label: value.label, value: key }));
  const row = makeSelect('cadastro_corporacao', 'Escolha sua corporação...', items);
  const payload = {
    content: '**Etapa 1:** selecione sua corporação.',
    components: [row],
  };
  if (isUpdate) return interaction.update(payload);
  return interaction.reply({ ...payload, flags: MessageFlags.Ephemeral });
}

async function showRankMenu(interaction, session) {
  const corporation = CORPORATIONS[session.corporationKey];
  const items = corporation.ranks.map((rank) => ({ label: rank, value: rank }));
  return interaction.update({
    content: `**Etapa 2/3:** selecione sua patente na ${corporation.label}.`,
    components: [makeSelect('cadastro_patente', 'Escolha sua patente...', items)],
  });
}

async function showUnitMenu(interaction, session) {
  const corporation = CORPORATIONS[session.corporationKey];
  const items = corporation.units.map((unit) => ({ label: unit.label, value: unit.label }));
  const step = corporation.ranks.length ? '3/3' : '2/2';
  return interaction.update({
    content: `**Etapa ${step}:** selecione sua unidade na ${corporation.label}.`,
    components: [makeSelect('cadastro_unidade', 'Escolha sua unidade...', items)],
  });
}

async function submitForApproval(interaction, session) {
  if (state.pending[interaction.user.id]) {
    sessions.delete(interaction.user.id);
    return replyEphemeral(interaction, '⏳ Você já possui uma solicitação aguardando decisão.');
  }

  const approvalChannel = await getTextChannel(interaction.guild, CONFIG.APPROVAL_CHANNEL_ID, 'aprovação');
  const corporation = CORPORATIONS[session.corporationKey];
  const embed = new EmbedBuilder()
    .setColor(0xeab308)
    .setTitle('⏳ NOVA SOLICITAÇÃO DE INCORPORAÇÃO')
    .setDescription('Uma solicitação aguarda aprovação ou recusa da equipe autorizada.')
    .addFields(
      { name: 'Solicitante', value: `<@${interaction.user.id}>  (\`${interaction.user.id}\`)`, inline: false },
      { name: 'Nome de Guerra', value: escapeMarkdown(session.name), inline: true },
      { name: 'Corporação', value: corporation.label, inline: true },
      { name: 'Patente', value: session.rank ? escapeMarkdown(session.rank) : 'Não se aplica', inline: true },
      { name: 'Unidade', value: escapeMarkdown(session.unit), inline: true },
    )
    .setThumbnail(interaction.user.displayAvatarURL())
    .setTimestamp();

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`cadastro_aprovar_${interaction.user.id}`)
      .setLabel('Aprovar')
      .setEmoji('✅')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`cadastro_recusar_${interaction.user.id}`)
      .setLabel('Recusar')
      .setEmoji('❌')
      .setStyle(ButtonStyle.Danger),
  );

  const reviewMessage = await approvalChannel.send({
    embeds: [embed],
    components: [buttons],
    allowedMentions: { parse: [] },
  });

  state.pending[interaction.user.id] = {
    guildId: interaction.guildId,
    userId: interaction.user.id,
    name: session.name,
    corporationKey: session.corporationKey,
    corporation: corporation.label,
    rank: session.rank || null,
    unit: session.unit,
    approvalChannelId: approvalChannel.id,
    approvalMessageId: reviewMessage.id,
    submittedAt: new Date().toISOString(),
  };

  try {
    saveState();
  } catch (error) {
    await reviewMessage.delete().catch(() => null);
    delete state.pending[interaction.user.id];
    throw error;
  }

  sessions.delete(interaction.user.id);
  return interaction.update({
    content: '✅ Sua solicitação foi enviada para análise. O resultado será registrado no canal de logs.',
    embeds: [],
    components: [],
  });
}

async function applyApprovedRegistration(guild, pending, moderator) {
  const member = await guild.members.fetch(pending.userId).catch(() => null);
  if (!member) throw new Error('O solicitante não está mais no servidor. Nenhum cargo foi alterado.');

  const me = guild.members.me || await guild.members.fetchMe();
  if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
    throw new Error('O bot precisa da permissão Gerenciar Cargos.');
  }
  if (!me.permissions.has(PermissionFlagsBits.ManageNicknames)) {
    throw new Error('O bot precisa da permissão Gerenciar Apelidos.');
  }
  if (!member.manageable) {
    throw new Error('O bot não consegue gerenciar este membro. Mova o cargo do bot para cima dos cargos do usuário.');
  }

  const targetRoleIds = getTargetRoleIds(pending.corporationKey, pending.unit);
  const managedRoleIds = getManagedRoleIds();

  for (const roleId of targetRoleIds) {
    const role = await guild.roles.fetch(roleId);
    if (!role) throw new Error(`O cargo configurado (${roleId}) não existe no servidor.`);
    if (role.managed || role.comparePositionTo(me.roles.highest) >= 0) {
      throw new Error(`O bot não pode atribuir o cargo ${role.name}. Coloque o cargo do bot acima dele.`);
    }
  }

  const nickname = buildNickname({
    corporationKey: pending.corporationKey,
    rank: pending.rank,
    unit: pending.unit,
    name: pending.name,
  });

  const toAdd = targetRoleIds.filter((roleId) => !member.roles.cache.has(roleId));
  const toRemove = managedRoleIds.filter((roleId) =>
    member.roles.cache.has(roleId) && !targetRoleIds.includes(roleId),
  );
  const oldNickname = member.nickname;
  let rolesAdded = false;
  let nicknameChanged = false;
  let rolesRemoved = false;
  const reason = `Cadastro aprovado por ${moderator.user.tag} (${moderator.id})`;

  try {
    if (toAdd.length) {
      await member.roles.add(toAdd, reason);
      rolesAdded = true;
    }
    if (member.nickname !== nickname) {
      await member.setNickname(nickname, reason);
      nicknameChanged = true;
    }
    if (toRemove.length) {
      await member.roles.remove(toRemove, reason);
      rolesRemoved = true;
    }
  } catch (error) {
    const rollbackErrors = [];
    if (nicknameChanged) {
      await member.setNickname(oldNickname, 'Reversão automática após falha no cadastro').catch((e) => rollbackErrors.push(e.message));
    }
    if (rolesAdded) {
      await member.roles.remove(toAdd, 'Reversão automática após falha no cadastro').catch((e) => rollbackErrors.push(e.message));
    }
    if (rolesRemoved) {
      await member.roles.add(toRemove, 'Reversão automática após falha no cadastro').catch((e) => rollbackErrors.push(e.message));
    }
    const suffix = rollbackErrors.length ? ` A reversão também teve falhas: ${rollbackErrors.join('; ')}` : ' As alterações realizadas foram revertidas.';
    throw new Error(`Não foi possível concluir a aprovação: ${error.message}.${suffix}`);
  }

  return { member, nickname, targetRoleIds, removedRoleCount: toRemove.length };
}

async function removeApprovalMessage(guild, pending) {
  const channel = await guild.channels.fetch(pending.approvalChannelId).catch(() => null);
  if (!channel || !channel.messages) return;
  const message = await channel.messages.fetch(pending.approvalMessageId).catch(() => null);
  if (message) await message.delete().catch(() => null);
}

async function sendDecisionLog(guild, pending, moderator, approved, details = null) {
  const channel = await getTextChannel(guild, CONFIG.LOG_CHANNEL_ID, 'logs');
  const embed = new EmbedBuilder()
    .setColor(approved ? 0x16a34a : 0xdc2626)
    .setTitle(approved ? '✅ CADASTRO APROVADO' : '❌ CADASTRO RECUSADO')
    .addFields(
      { name: 'Solicitante', value: `<@${pending.userId}>  (\`${pending.userId}\`)`, inline: false },
      { name: 'Nome de Guerra', value: escapeMarkdown(pending.name), inline: true },
      { name: 'Corporação', value: pending.corporation, inline: true },
      { name: 'Patente', value: pending.rank ? escapeMarkdown(pending.rank) : 'Não se aplica', inline: true },
      { name: 'Unidade', value: escapeMarkdown(pending.unit), inline: true },
      { name: approved ? 'Aprovado por' : 'Recusado por', value: `<@${moderator.id}>`, inline: true },
    )
    .setTimestamp();

  if (approved && details) {
    embed.addFields({ name: 'Nickname aplicado', value: `\`${escapeMarkdown(details.nickname)}\``, inline: true });
  }

  await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
}

async function handleDecision(interaction, approved) {
  const userId = interaction.customId.split('_').at(-1);
  if (!userId || !state.pending[userId]) {
    return replyEphemeral(interaction, 'Esta solicitação não está mais pendente ou já foi processada.');
  }
  if (processing.has(userId)) {
    return replyEphemeral(interaction, '⏳ Esta solicitação já está sendo processada por outro membro da equipe.');
  }

  const moderator = await getGuildMember(interaction.guild, interaction.user.id);
  if (!canManage(moderator)) {
    return replyEphemeral(interaction, '❌ Você não tem autorização. Apenas administradores do Discord ou membros com o cargo autorizador podem aprovar ou recusar.');
  }

  const pending = state.pending[userId];
  if (pending.guildId !== CONFIG.GUILD_ID || interaction.guildId !== CONFIG.GUILD_ID) {
    return replyEphemeral(interaction, '❌ Esta solicitação pertence a outro servidor.');
  }

  processing.add(userId);
  await interaction.deferUpdate();

  try {
    let details = null;
    if (approved) {
      details = await applyApprovedRegistration(interaction.guild, pending, moderator);
    }

    // O evento final é enviado somente para o canal de logs.
    await sendDecisionLog(interaction.guild, pending, moderator, approved, details);
    await removeApprovalMessage(interaction.guild, pending);
    delete state.pending[userId];
    saveState();

    await interaction.followUp({
      content: approved
        ? `✅ Cadastro de <@${userId}> aprovado. Cargos e nickname atualizados.`
        : `❌ Cadastro de <@${userId}> recusado. A mensagem de análise foi removida.`,
      flags: MessageFlags.Ephemeral,
      allowedMentions: { users: [userId] },
    });
  } catch (error) {
    console.error(`Erro ao ${approved ? 'aprovar' : 'recusar'} solicitação de ${userId}:`, error);
    await interaction.followUp({
      content: `⚠️ Não foi possível finalizar esta decisão: ${error.message}\nA solicitação continua pendente para permitir uma nova tentativa.`,
      flags: MessageFlags.Ephemeral,
    }).catch(() => null);
  } finally {
    processing.delete(userId);
  }
}

async function registerCommands(client) {
  const command = new SlashCommandBuilder()
    .setName('painel')
    .setDescription('Publica o painel de cadastro no canal configurado.')
    .toJSON();

  const current = await client.application.commands.fetch({ guildId: CONFIG.GUILD_ID });
  const existing = current.find((item) => item.name === 'painel');
  if (existing) {
    await client.application.commands.edit(existing.id, command, CONFIG.GUILD_ID);
  } else {
    await client.application.commands.create(command, CONFIG.GUILD_ID);
  }
  console.log('✅ Comando /painel registrado no servidor configurado.');
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
});

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`✅ Bot online como ${readyClient.user.tag}`);
  try {
    await registerCommands(readyClient);
  } catch (error) {
    console.error('❌ Não foi possível registrar /painel:', error);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (!interaction.inGuild() || interaction.guildId !== CONFIG.GUILD_ID) {
      if (interaction.isRepliable()) await replyEphemeral(interaction, '❌ Este sistema só funciona no servidor configurado.');
      return;
    }

    if (interaction.isChatInputCommand() && interaction.commandName === 'painel') {
      return await publishPanel(interaction);
    }

    if (interaction.isButton() && interaction.customId === 'cadastro_iniciar') {
      return await openRegistration(interaction);
    }

    if (interaction.isModalSubmit() && interaction.customId === 'cadastro_modal_nome') {
      const name = normalizeName(interaction.fields.getTextInputValue('nome_guerra'));
      if (name.length < 2 || name.length > 32) {
        return replyEphemeral(interaction, '❌ Informe um Nome de Guerra com 2 a 32 caracteres.');
      }
      if (state.pending[interaction.user.id]) {
        return replyEphemeral(interaction, '⏳ Você já possui uma solicitação aguardando decisão.');
      }
      const session = { name, createdAt: Date.now(), corporationKey: null, rank: null, unit: null };
      sessions.set(interaction.user.id, session);
      return await showCorporationMenu(interaction, session);
    }

    if (interaction.isStringSelectMenu() && interaction.customId === 'cadastro_corporacao') {
      const session = sessionFor(interaction.user.id);
      const key = interaction.values[0];
      if (!session || !CORPORATIONS[key]) {
        return replyEphemeral(interaction, '⌛ Seu cadastro expirou. Clique em Iniciar Cadastro novamente.');
      }
      session.corporationKey = key;
      session.rank = null;
      session.unit = null;
      const corporation = CORPORATIONS[key];
      if (corporation.ranks.length) return await showRankMenu(interaction, session);
      return await showUnitMenu(interaction, session);
    }

    if (interaction.isStringSelectMenu() && interaction.customId === 'cadastro_patente') {
      const session = sessionFor(interaction.user.id);
      const rank = interaction.values[0];
      const corporation = session && CORPORATIONS[session.corporationKey];
      if (!session || !corporation || !corporation.ranks.includes(rank)) {
        return replyEphemeral(interaction, '⌛ Seu cadastro expirou ou a patente selecionada é inválida. Reinicie o cadastro.');
      }
      session.rank = rank;
      return await showUnitMenu(interaction, session);
    }

    if (interaction.isStringSelectMenu() && interaction.customId === 'cadastro_unidade') {
      const session = sessionFor(interaction.user.id);
      const corporation = session && CORPORATIONS[session.corporationKey];
      const unit = interaction.values[0];
      if (!session || !corporation || !corporation.units.some((item) => item.label === unit)) {
        return replyEphemeral(interaction, '⌛ Seu cadastro expirou ou a unidade selecionada é inválida. Reinicie o cadastro.');
      }
      session.unit = unit;
      return interaction.update({
        content: '✅ Revise os dados abaixo e confirme o envio para análise.',
        embeds: [reviewEmbed(interaction.user, session)],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('cadastro_confirmar').setLabel('Enviar para análise').setEmoji('✅').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId('cadastro_cancelar').setLabel('Cancelar').setStyle(ButtonStyle.Secondary),
          ),
        ],
      });
    }

    if (interaction.isButton() && interaction.customId === 'cadastro_confirmar') {
      const session = sessionFor(interaction.user.id);
      if (!session || !session.corporationKey || !session.unit) {
        return replyEphemeral(interaction, '⌛ Seu cadastro expirou. Clique em Iniciar Cadastro novamente.');
      }
      return await submitForApproval(interaction, session);
    }

    if (interaction.isButton() && interaction.customId === 'cadastro_cancelar') {
      sessions.delete(interaction.user.id);
      return interaction.update({ content: 'Cadastro cancelado.', embeds: [], components: [] });
    }

    if (interaction.isButton() && interaction.customId.startsWith('cadastro_aprovar_')) {
      return await handleDecision(interaction, true);
    }

    if (interaction.isButton() && interaction.customId.startsWith('cadastro_recusar_')) {
      return await handleDecision(interaction, false);
    }
  } catch (error) {
    console.error('Erro ao processar interação:', error);
    if (interaction.isRepliable()) {
      await replyEphemeral(interaction, `⚠️ Ocorreu um erro ao processar a ação: ${error.message}`).catch(() => null);
    }
  }
});

client.on(Events.Error, (error) => console.error('Erro do cliente Discord:', error));
process.on('unhandledRejection', (error) => console.error('Promise rejeitada não tratada:', error));

client.login(TOKEN);
