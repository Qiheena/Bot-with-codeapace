const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const config = require('../config/botConfig');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('play')
        .setDescription('गाना play करें')
        .addStringOption(option =>
            option.setName('query')
                .setDescription('Song name या URL')
                .setRequired(true)),

    async execute(interaction) {
        const voiceChannel = interaction.member.voice.channel;
        if (!voiceChannel) {
            return interaction.reply({ 
                content: '❌ आपको voice channel में होना चाहिए!', 
                ephemeral: true 
            });
        }

        const query = interaction.options.getString('query');
        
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

            console.log(`[SLASH SEARCH] Searching for: ${query}`);
            const res = await manager.search({ query, source: 'youtube' }, interaction.user);
            console.log(`[SLASH SEARCH] Result:`, { loadType: res?.loadType, tracksCount: res?.tracks?.length });
            
            if (!res || !res.tracks || res.tracks.length === 0 || res.loadType === 'error') {
                const errorMsg = res?.exception?.message || 'कोई result नहीं मिला';
                console.error('Search error:', res?.exception || 'No results');
                return interaction.editReply({ 
                    content: `❌ ${errorMsg.slice(0, 100)}` 
                });
            }

            if (res.loadType === 'playlist') {
                for (const track of res.tracks) {
                    player.queue.add(track);
                }

                const embed = new EmbedBuilder()
                    .setTitle(`${config.EMOJIS.MUSIC} Playlist Added`)
                    .setDescription(`**${res.playlistInfo?.name || 'Playlist'}**\n\n✅ ${res.tracks.length} गाने queue में add हो गए!`)
                    .setColor(config.COLORS.SUCCESS);
                
                await interaction.editReply({ embeds: [embed] });

                if (!player.playing && !player.paused) {
                    player.play();
                }
            } else {
                const track = res.tracks[0];
                player.queue.add(track);

                if (player.playing || player.paused) {
                    const embed = new EmbedBuilder()
                        .setTitle(`${config.EMOJIS.MUSIC} Queue में Add किया`)
                        .setDescription(`**[${track.title}](${track.uri})**\n\nPosition: #${player.queue.size}`)
                        .setThumbnail(track.artworkUrl || 'https://i.imgur.com/QnJBZPq.png')
                        .setColor(config.COLORS.SUCCESS);
                    await interaction.editReply({ embeds: [embed] });
                } else {
                    const embed = new EmbedBuilder()
                        .setDescription(`${config.EMOJIS.LOADING} Starting playback...`)
                        .setColor(config.COLORS.INFO);
                    await interaction.editReply({ embeds: [embed] });
                    player.play();
                }
            }

        } catch (error) {
            console.error('Play slash command error:', error);
            
            const errorMsg = error.message || 'Unknown error occurred';
            await interaction.editReply({ 
                content: `❌ Error: ${errorMsg.slice(0, 200)}` 
            }).catch(console.error);
        }
    },
};
