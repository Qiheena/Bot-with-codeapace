const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const config = require('../config/botConfig');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('playlist')
        .setDescription('Playlist play करें')
        .addStringOption(option =>
            option.setName('url')
                .setDescription('Playlist URL (YouTube या Spotify)')
                .setRequired(true)),

    async execute(interaction) {
        const voiceChannel = interaction.member.voice.channel;
        if (!voiceChannel) {
            return interaction.reply({ 
                content: '❌ आपको voice channel में होना चाहिए!', 
                ephemeral: true 
            });
        }

        const playlistUrl = interaction.options.getString('url');
        
        await interaction.deferReply();

        try {
            const manager = global.moonlink;
            if (!manager) {
                return interaction.editReply({ 
                    content: '❌ Music system initialize नहीं है!' 
                });
            }

            let player = manager.players.get(interaction.guild.id);
            
            if (!player) {
                player = manager.players.create({
                    guildId: interaction.guild.id,
                    voiceChannelId: voiceChannel.id,
                    textChannelId: interaction.channel.id,
                    selfDeafen: true,
                    volume: 50
                });
            } else if (player.voiceChannelId !== voiceChannel.id) {
                return interaction.editReply({ 
                    content: '❌ Bot पहले से दूसरे voice channel में है!' 
                });
            }

            if (!player.connected) {
                await player.connect({ setDeaf: true });
            }

            console.log(`[PLAYLIST] Searching for: ${playlistUrl}`);
            const res = await manager.search({ query: playlistUrl, source: 'youtube' }, interaction.user);
            console.log(`[PLAYLIST] Result:`, { loadType: res?.loadType, tracksCount: res?.tracks?.length });
            
            if (!res || !res.tracks || res.tracks.length === 0 || res.loadType === 'error') {
                const errorMsg = res?.exception?.message || 'Playlist load नहीं हो सका';
                console.error('Playlist search error:', res?.exception || 'No results');
                return interaction.editReply({ 
                    content: `❌ ${errorMsg.slice(0, 100)}` 
                });
            }

            const wasEmpty = !player.playing && !player.paused;

            for (const track of res.tracks) {
                player.queue.add(track);
            }

            const playlistName = res.playlistInfo?.name || 'Playlist';
            const trackCount = res.tracks.length;

            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.MUSIC} Playlist Added`)
                .setDescription(`**${playlistName}**\n\n✅ ${trackCount} गाने queue में add हो गए!`)
                .addFields(
                    { name: '📋 Total Queue', value: `${player.queue.size} songs`, inline: true },
                    { name: '👤 Requested by', value: interaction.user.toString(), inline: true }
                )
                .setColor(config.COLORS.SUCCESS)
                .setTimestamp();

            if (res.tracks[0]?.artworkUrl) {
                embed.setThumbnail(res.tracks[0].artworkUrl);
            }

            await interaction.editReply({ embeds: [embed] });

            if (wasEmpty) {
                player.play();
            }

        } catch (error) {
            console.error('Playlist slash command error:', error);
            
            const errorMsg = error.message || 'Unknown error occurred';
            await interaction.editReply({ 
                content: `❌ Error: ${errorMsg.slice(0, 200)}` 
            }).catch(console.error);
        }
    },
};
