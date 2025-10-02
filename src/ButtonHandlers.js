const config = require('../config/botConfig');

// Handle button interactions with Moonlink
async function handleButtonInteraction(interaction, guildSettings) {
    const lang = guildSettings.language || 'hi';

    try {
        await interaction.deferReply({ ephemeral: true });

        const player = global.moonlink?.players.get(interaction.guild.id);

        if (!player || !player.queue.current) {
            return await interaction.editReply({
                content: lang === 'hi' 
                    ? '📭 कोई गाना play नहीं हो रहा है!'
                    : '📭 No music is currently playing!',
                ephemeral: true
            });
        }

        // Handle button actions
        switch (interaction.customId) {
            case 'pause_resume':
            case 'music_pause':
                if (player.paused) {
                    player.pause(false);
                    await interaction.editReply({ 
                        content: '▶️ Resumed!',
                        ephemeral: true 
                    });
                } else {
                    player.pause(true);
                    await interaction.editReply({ 
                        content: '⏸️ Paused!',
                        ephemeral: true 
                    });
                }
                break;

            case 'skip':
            case 'music_skip':
                const currentTrack = player.queue.current;
                player.skip();
                await interaction.editReply({ 
                    content: `⏭️ Skipped: **${currentTrack.title}**!`,
                    ephemeral: true 
                });
                break;

            case 'stop':
            case 'music_stop':
                player.destroy();
                await interaction.editReply({ 
                    content: '⏹️ Stopped and cleared queue!',
                    ephemeral: true 
                });
                break;

            case 'shuffle':
            case 'music_shuffle':
                if (player.queue.size === 0) {
                    await interaction.editReply({ 
                        content: '📭 Queue is empty!',
                        ephemeral: true 
                    });
                } else {
                    player.queue.shuffle();
                    await interaction.editReply({ 
                        content: '🔀 Queue shuffled!',
                        ephemeral: true 
                    });
                }
                break;

            case 'loop':
            case 'music_loop':
                let newLoop = 'none';
                if (player.loop === 'none') {
                    newLoop = 'track';
                } else if (player.loop === 'track') {
                    newLoop = 'queue';
                }
                player.setLoop(newLoop);
                
                const loopText = newLoop === 'track' ? 'TRACK' : 
                                newLoop === 'queue' ? 'QUEUE' : 'OFF';
                await interaction.editReply({ 
                    content: `🔁 Loop: ${loopText}!`,
                    ephemeral: true 
                });
                break;

            case 'autoplay':
            case 'music_autoplay':
                player.setAutoPlay(!player.autoPlay);
                await interaction.editReply({ 
                    content: `🎵 Autoplay ${player.autoPlay ? 'ON' : 'OFF'}!`,
                    ephemeral: true 
                });
                break;

            case 'queue':
            case 'music_queue':
                let queueText = '';
                if (player.queue.current) {
                    queueText += `**Now Playing:**\n${player.queue.current.title}\n\n`;
                }
                if (player.queue.size > 0) {
                    queueText += '**Up Next:**\n';
                    const tracks = player.queue.tracks.slice(0, 5);
                    tracks.forEach((track, i) => {
                        queueText += `${i + 1}. ${track.title}\n`;
                    });
                    if (player.queue.size > 5) {
                        queueText += `\n...और ${player.queue.size - 5} गाने`;
                    }
                } else {
                    queueText += 'Queue empty hai!';
                }
                await interaction.editReply({ 
                    content: queueText,
                    ephemeral: true 
                });
                break;

            case 'music_volume_up':
                const newVolumeUp = Math.min(player.volume + 10, 200);
                player.setVolume(newVolumeUp);
                await interaction.editReply({ 
                    content: `🔊 Volume increased to ${newVolumeUp}%`,
                    ephemeral: true 
                });
                break;

            case 'music_volume_down':
                const newVolumeDown = Math.max(player.volume - 10, 0);
                player.setVolume(newVolumeDown);
                await interaction.editReply({ 
                    content: `🔉 Volume decreased to ${newVolumeDown}%`,
                    ephemeral: true 
                });
                break;

            case 'music_clear_queue':
                if (player.queue.size > 0) {
                    const clearedCount = player.queue.size;
                    player.queue.clear();
                    await interaction.editReply({ 
                        content: `🗑️ Cleared ${clearedCount} songs from queue!`,
                        ephemeral: true 
                    });
                } else {
                    await interaction.editReply({ 
                        content: '📭 Queue is already empty!',
                        ephemeral: true 
                    });
                }
                break;

            default:
                await interaction.editReply({ 
                    content: '❌ Unknown button action!',
                    ephemeral: true 
                });
        }

    } catch (error) {
        console.error('❌ Button interaction error:', error);
        const errorMsg = error.message || 'Unknown error occurred';
        try {
            await interaction.editReply({ 
                content: `❌ Error: ${errorMsg.slice(0, 200)}`,
                ephemeral: true 
            });
        } catch (e) {
            console.error('❌ Error sending error reply:', e);
        }
    }
}

module.exports = {
    handleButtonInteraction
};
