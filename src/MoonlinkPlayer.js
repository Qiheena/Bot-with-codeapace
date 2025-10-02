const { Manager } = require('moonlink.js');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../config/botConfig');

function setupMoonlink(client) {
    const port = parseInt(process.env.LAVALINK_PORT) || 443;
    const secure = process.env.LAVALINK_SECURE === 'true' || port === 443;
    
    if (!process.env.LAVALINK_PASSWORD) {
        throw new Error('LAVALINK_PASSWORD environment variable is required');
    }
    
    const manager = new Manager({
        nodes: [
            {
                host: process.env.LAVALINK_HOST || 'lavalink-bn8u.onrender.com',
                port: port,
                password: process.env.LAVALINK_PASSWORD,
                secure: secure,
                identifier: 'Main-Node'
            }
        ],
        sendPayload: (guildId, payload) => {
            const guild = client.guilds.cache.get(guildId);
            if (guild?.shard) {
                guild.shard.send(payload);
            }
        },
        options: {
            autoPlay: true,
            clientName: 'RagaBot/2.0.0'
        }
    });

    client.on('raw', (data) => manager.packetUpdate(data));

    manager.on('nodeCreate', (node) => {
        console.log(`🎵 Lavalink node ${node.identifier} created`);
        console.log(`📡 Attempting connection to: ${secure ? 'wss' : 'ws'}://${node.host}:${node.port}`);
    });

    manager.on('nodeConnect', (node) => {
        console.log(`✅ Lavalink node ${node.identifier} connected!`);
    });

    manager.on('nodeDisconnect', (node, reason) => {
        console.log(`❌ Lavalink node ${node.identifier} disconnected:`, reason);
    });

    manager.on('nodeError', (node, error) => {
        console.error(`⚠️ Lavalink node ${node.identifier} error:`, error);
        console.error(`Error details:`, error.stack || error);
    });

    manager.on('nodeReconnect', (node) => {
        console.log(`🔄 Lavalink node ${node.identifier} reconnecting...`);
    });

    manager.on('trackStart', async (player, track) => {
        const channel = client.channels.cache.get(player.textChannel);
        if (!channel) return;

        console.log(`[${player.guildId}] ▶️ Now playing: ${track.title}`);

        const embed = new EmbedBuilder()
            .setTitle('🎵 अब play हो रहा है')
            .setDescription(`**[${track.title}](${track.uri})**`)
            .addFields(
                { name: '⏱️ Duration', value: formatDuration(track.duration), inline: true },
                { name: '👤 Author', value: track.author || 'Unknown', inline: true },
                { name: '🔊 Volume', value: `${player.volume}%`, inline: true }
            )
            .setThumbnail(track.artworkUrl || 'https://i.imgur.com/QnJBZPq.png')
            .setColor(config.COLORS.SUCCESS);

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('pause_resume')
                .setEmoji('⏯️')
                .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
                .setCustomId('skip')
                .setEmoji('⏭️')
                .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
                .setCustomId('stop')
                .setEmoji('⏹️')
                .setStyle(ButtonStyle.Danger),
            new ButtonBuilder()
                .setCustomId('loop')
                .setEmoji('🔁')
                .setStyle(player.loop === 'track' ? ButtonStyle.Success : ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId('queue')
                .setEmoji('📋')
                .setStyle(ButtonStyle.Secondary)
        );

        channel.send({ embeds: [embed], components: [row] }).catch(console.error);
    });

    manager.on('trackEnd', (player, track) => {
        console.log(`[${player.guildId}] ✅ Track ended: ${track.title}`);
    });

    manager.on('queueEnd', (player) => {
        const channel = client.channels.cache.get(player.textChannel);
        console.log(`[${player.guildId}] 🏁 Queue finished`);
        
        if (channel) {
            channel.send('✅ Queue khatam ho gayi! 👋').catch(console.error);
        }
        
        player.destroy();
    });

    manager.on('playerDisconnect', (player) => {
        console.log(`[${player.guildId}] 👋 Player disconnected from voice`);
    });

    manager.on('trackError', (player, track, error) => {
        console.error(`[${player.guildId}] ❌ Track error:`, error);
        const channel = client.channels.cache.get(player.textChannel);
        
        if (channel) {
            channel.send(`❌ Error playing **${track.title}**: ${error.message?.slice(0, 100) || 'Unknown error'}`).catch(console.error);
        }
    });

    manager.init(client.user.id);

    return manager;
}

function formatDuration(ms) {
    if (!ms || ms === 0) return 'Live';
    
    const seconds = Math.floor((ms / 1000) % 60);
    const minutes = Math.floor((ms / (1000 * 60)) % 60);
    const hours = Math.floor(ms / (1000 * 60 * 60));
    
    if (hours > 0) {
        return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

module.exports = { setupMoonlink, formatDuration };
