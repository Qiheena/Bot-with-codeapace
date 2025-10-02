const { EmbedBuilder } = require('discord.js');
const config = require('../config/botConfig');
const { getCachedGuildSettings } = require('../utils/CacheManager');

// Helper function to check if user is in voice channel
function checkVoiceChannel(message) {
    const userChannel = message.member.voice.channel;
    if (!userChannel) {
        return { valid: false, error: '❌ आपको voice channel में होना चाहिए!' };
    }
    return { valid: true, channel: userChannel };
}

// Helper function to get or create player
function getPlayer(message) {
    const manager = global.moonlink;
    if (!manager) {
        throw new Error('Moonlink manager not initialized');
    }

    let player = manager.players.get(message.guild.id);
    
    if (!player) {
        const voiceCheck = checkVoiceChannel(message);
        if (!voiceCheck.valid) {
            throw new Error(voiceCheck.error);
        }

        player = manager.players.create({
            guildId: message.guild.id,
            voiceChannelId: voiceCheck.channel.id,
            textChannelId: message.channel.id,
            selfDeafen: true,
            volume: 50
        });
    }

    return player;
}

// Play Command
async function handlePlayCommand(message, args, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    const voiceCheck = checkVoiceChannel(message);
    if (!voiceCheck.valid) {
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(voiceCheck.error)
            .setColor(config.COLORS.ERROR);
        return await message.reply({ embeds: [embed] });
    }

    if (!args.length) {
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.WARNING} Missing Query`)
            .setDescription(`Please provide a song name or URL!\nExample: \`${guildSettings.prefix}play Tum Hi Ho\``)
            .setColor(config.COLORS.WARNING);
        return await message.reply({ embeds: [embed] });
    }

    const query = args.join(' ');
    const loadingEmbed = new EmbedBuilder()
        .setDescription(`${config.EMOJIS.LOADING} ${messages.LOADING}`)
        .setColor(config.COLORS.INFO);
    const loadingMsg = await message.reply({ embeds: [loadingEmbed] });

    try {
        const player = getPlayer(message);
        
        if (!player.connected) {
            await player.connect({ setDeaf: true });
        }

        console.log(`[SEARCH] Searching for: ${query}`);
        const res = await global.moonlink.search({ query, source: 'youtube' }, message.author);
        console.log(`[SEARCH] Result:`, { loadType: res?.loadType, tracksCount: res?.tracks?.length });
        
        if (!res || !res.tracks || res.tracks.length === 0) {
            console.error(`[SEARCH] No results found for: ${query}`);
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.ERROR} Not Found`)
                .setDescription(messages.NO_RESULTS)
                .setColor(config.COLORS.ERROR);
            return await loadingMsg.edit({ embeds: [embed] });
        }

        if (res.loadType === 'playlist') {
            for (const track of res.tracks) {
                player.queue.add(track);
            }

            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.MUSIC} Playlist Added`)
                .setDescription(`**${res.playlistInfo?.name || 'Playlist'}**\n\n✅ ${res.tracks.length} गाने queue में add हो गए!`)
                .setColor(config.COLORS.SUCCESS);
            await loadingMsg.edit({ embeds: [embed] });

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
                await loadingMsg.edit({ embeds: [embed] });
            } else {
                await loadingMsg.delete().catch(() => {});
                player.play();
            }
        }

    } catch (error) {
        console.error('Play command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(`Error: ${error.message || messages.ERROR_OCCURRED}`)
            .setColor(config.COLORS.ERROR);
        await loadingMsg.edit({ embeds: [embed] });
    }
}

// Skip Command
async function handleSkipCommand(message, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    try {
        const player = global.moonlink.players.get(message.guild.id);
        
        if (!player || !player.queue.current) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.ERROR} Error`)
                .setDescription(messages.NO_SONG_PLAYING)
                .setColor(config.COLORS.ERROR);
            return await message.reply({ embeds: [embed] });
        }

        const currentTrack = player.queue.current;
        player.skip();

        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.SKIP} गाना Skip किया`)
            .setDescription(`**${currentTrack.title}**`)
            .setColor(config.COLORS.SUCCESS);
        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Skip command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(messages.ERROR_OCCURRED)
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

// Stop Command
async function handleStopCommand(message, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    try {
        const player = global.moonlink.players.get(message.guild.id);
        
        if (!player) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.ERROR} Error`)
                .setDescription(messages.NO_SONG_PLAYING)
                .setColor(config.COLORS.ERROR);
            return await message.reply({ embeds: [embed] });
        }

        player.destroy();

        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.STOP} Music Stopped`)
            .setDescription(messages.MUSIC_STOPPED)
            .setColor(config.COLORS.SUCCESS);
        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Stop command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(messages.ERROR_OCCURRED)
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

// Pause Command
async function handlePauseCommand(message, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    try {
        const player = global.moonlink.players.get(message.guild.id);
        
        if (!player || !player.queue.current) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.ERROR} Error`)
                .setDescription(messages.NO_SONG_PLAYING)
                .setColor(config.COLORS.ERROR);
            return await message.reply({ embeds: [embed] });
        }

        player.pause(true);

        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.PAUSE} Music Paused`)
            .setDescription(messages.MUSIC_PAUSED)
            .setColor(config.COLORS.SUCCESS);
        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Pause command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(messages.ERROR_OCCURRED)
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

// Resume Command
async function handleResumeCommand(message, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    try {
        const player = global.moonlink.players.get(message.guild.id);
        
        if (!player || !player.queue.current) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.ERROR} Error`)
                .setDescription(messages.NO_SONG_PLAYING)
                .setColor(config.COLORS.ERROR);
            return await message.reply({ embeds: [embed] });
        }

        player.pause(false);

        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.PLAY} Music Resumed`)
            .setDescription(messages.MUSIC_RESUMED)
            .setColor(config.COLORS.SUCCESS);
        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Resume command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(messages.ERROR_OCCURRED)
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

// Volume Command
async function handleVolumeCommand(message, args, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    try {
        const player = global.moonlink.players.get(message.guild.id);
        
        if (!player) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.ERROR} Error`)
                .setDescription(messages.NO_SONG_PLAYING)
                .setColor(config.COLORS.ERROR);
            return await message.reply({ embeds: [embed] });
        }

        if (!args.length) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.VOLUME} Current Volume`)
                .setDescription(`Volume: **${player.volume}%**`)
                .setColor(config.COLORS.INFO);
            return await message.reply({ embeds: [embed] });
        }

        const volume = parseInt(args[0]);
        if (isNaN(volume) || volume < 0 || volume > 200) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.WARNING} Invalid Volume`)
                .setDescription('Volume must be between 0 and 200')
                .setColor(config.COLORS.WARNING);
            return await message.reply({ embeds: [embed] });
        }

        player.setVolume(volume);

        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.VOLUME} Volume Set`)
            .setDescription(`${messages.VOLUME_SET} **${volume}%**`)
            .setColor(config.COLORS.SUCCESS);
        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Volume command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(messages.ERROR_OCCURRED)
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

// Queue Command
async function handleQueueCommand(message, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    try {
        const player = global.moonlink.players.get(message.guild.id);
        
        if (!player || (!player.queue.current && player.queue.size === 0)) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.ERROR} Error`)
                .setDescription(messages.QUEUE_EMPTY)
                .setColor(config.COLORS.ERROR);
            return await message.reply({ embeds: [embed] });
        }

        const current = player.queue.current;
        const queue = player.queue;
        
        let description = '';
        
        if (current) {
            description += `**🎵 अब play हो रहा है:**\n[${current.title}](${current.uri})\n\n`;
        }

        if (queue.size > 0) {
            description += `**📋 Queue (${queue.size} songs):**\n`;
            const tracks = queue.tracks.slice(0, 10);
            tracks.forEach((track, index) => {
                description += `${index + 1}. [${track.title}](${track.uri})\n`;
            });
            
            if (queue.size > 10) {
                description += `\n...और ${queue.size - 10} गाने`;
            }
        }

        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.QUEUE} Music Queue`)
            .setDescription(description || 'Queue empty hai!')
            .setColor(config.COLORS.MUSIC);
        
        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Queue command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(messages.ERROR_OCCURRED)
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

// Now Playing Command
async function handleNowPlayingCommand(message, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    try {
        const player = global.moonlink.players.get(message.guild.id);
        
        if (!player || !player.queue.current) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.ERROR} Error`)
                .setDescription(messages.NO_SONG_PLAYING)
                .setColor(config.COLORS.ERROR);
            return await message.reply({ embeds: [embed] });
        }

        const track = player.queue.current;
        const { formatDuration } = require('./MoonlinkPlayer');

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

        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Now playing command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(messages.ERROR_OCCURRED)
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

// Loop Command
async function handleLoopCommand(message, args, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    try {
        const player = global.moonlink.players.get(message.guild.id);
        
        if (!player) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.ERROR} Error`)
                .setDescription(messages.NO_SONG_PLAYING)
                .setColor(config.COLORS.ERROR);
            return await message.reply({ embeds: [embed] });
        }

        // Toggle loop mode: 0 (none) -> 1 (track) -> 2 (queue) -> 0
        let newLoop = 0;
        if (player.loop === 0) {
            newLoop = 1;
        } else if (player.loop === 1) {
            newLoop = 2;
        }

        player.setLoop(newLoop);

        const loopText = newLoop === 1 ? 'एक गाना repeat होगा' : 
                        newLoop === 2 ? 'पूरा queue repeat होगा' : 
                        'Loop off कर दिया';

        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.LOOP} Loop Mode`)
            .setDescription(`✅ ${loopText}`)
            .setColor(config.COLORS.SUCCESS);
        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Loop command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(messages.ERROR_OCCURRED)
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

// Shuffle Command
async function handleShuffleCommand(message, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    try {
        const player = global.moonlink.players.get(message.guild.id);
        
        if (!player || player.queue.size === 0) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.ERROR} Error`)
                .setDescription(messages.QUEUE_EMPTY)
                .setColor(config.COLORS.ERROR);
            return await message.reply({ embeds: [embed] });
        }

        player.queue.shuffle();

        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.SHUFFLE} Queue Shuffled`)
            .setDescription(messages.QUEUE_SHUFFLED)
            .setColor(config.COLORS.SUCCESS);
        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Shuffle command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(messages.ERROR_OCCURRED)
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

// Join Command
async function handleJoinCommand(message, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    const voiceCheck = checkVoiceChannel(message);
    if (!voiceCheck.valid) {
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(voiceCheck.error)
            .setColor(config.COLORS.ERROR);
        return await message.reply({ embeds: [embed] });
    }

    try {
        const player = getPlayer(message);
        await player.connect({ setDeaf: true });

        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.SUCCESS} Joined`)
            .setDescription(`✅ Voice channel में join कर लिया!`)
            .setColor(config.COLORS.SUCCESS);
        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Join command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(messages.ERROR_OCCURRED)
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

// Leave Command
async function handleLeaveCommand(message, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    try {
        const player = global.moonlink.players.get(message.guild.id);
        
        if (!player) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.ERROR} Error`)
                .setDescription('Bot voice channel में नहीं है!')
                .setColor(config.COLORS.ERROR);
            return await message.reply({ embeds: [embed] });
        }

        player.destroy();

        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.SUCCESS} Left`)
            .setDescription('✅ Voice channel se disconnect हो गया!')
            .setColor(config.COLORS.SUCCESS);
        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Leave command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(messages.ERROR_OCCURRED)
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

// Status Command
async function handleStatusCommand(message, guildSettings) {
    try {
        const uptime = process.uptime();
        const days = Math.floor(uptime / 86400);
        const hours = Math.floor((uptime % 86400) / 3600);
        const minutes = Math.floor((uptime % 3600) / 60);
        const seconds = Math.floor(uptime % 60);

        const uptimeStr = `${days}d ${hours}h ${minutes}m ${seconds}s`;
        const memoryUsage = (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2);
        const totalPlayers = global.moonlink ? global.moonlink.players.size : 0;

        const embed = new EmbedBuilder()
            .setTitle('🤖 Bot Status')
            .addFields(
                { name: '🏓 Ping', value: `${message.client.ws.ping}ms`, inline: true },
                { name: '⏱️ Uptime', value: uptimeStr, inline: true },
                { name: '🖥️ Memory', value: `${memoryUsage} MB`, inline: true },
                { name: '📊 Servers', value: `${message.client.guilds.cache.size}`, inline: true },
                { name: '🎵 Active Players', value: `${totalPlayers}`, inline: true },
                { name: '👥 Users', value: `${message.client.users.cache.size}`, inline: true }
            )
            .setColor(config.COLORS.INFO)
            .setTimestamp();

        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Status command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription('Status check करने में error आई!')
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

// Help Command
async function handleHelpCommand(message, guildSettings) {
    const prefix = guildSettings.prefix;

    const embed = new EmbedBuilder()
        .setTitle('📋 Bot Commands')
        .setDescription(`Prefix: \`${prefix}\`\n\n**🎵 Music Commands:**`)
        .addFields(
            { name: `${prefix}play [song]`, value: 'गाना play करो', inline: true },
            { name: `${prefix}skip`, value: 'गाना skip करो', inline: true },
            { name: `${prefix}stop`, value: 'Music stop करो', inline: true },
            { name: `${prefix}pause`, value: 'Music pause करो', inline: true },
            { name: `${prefix}resume`, value: 'Music resume करो', inline: true },
            { name: `${prefix}volume [0-200]`, value: 'Volume set करो', inline: true },
            { name: `${prefix}queue`, value: 'Queue देखो', inline: true },
            { name: `${prefix}nowplaying`, value: 'Current song देखो', inline: true },
            { name: `${prefix}loop`, value: 'Loop toggle करो', inline: true },
            { name: `${prefix}shuffle`, value: 'Queue shuffle करो', inline: true },
            { name: `${prefix}join`, value: 'Voice join करो', inline: true },
            { name: `${prefix}leave`, value: 'Voice leave करो', inline: true },
            { name: `${prefix}status`, value: 'Bot status देखो', inline: true },
            { name: `${prefix}help`, value: 'Help menu देखो', inline: true }
        )
        .setColor(config.COLORS.INFO)
        .setFooter({ text: 'RagaBot - Powered by Lavalink + Moonlink.js' });

    await message.reply({ embeds: [embed] });
}

// Placeholder functions for compatibility
async function handleClearCommand(message, guildSettings) {
    const lang = guildSettings.language || 'hi';
    const messages = config.MESSAGES[lang];

    try {
        const player = global.moonlink.players.get(message.guild.id);
        
        if (!player || player.queue.size === 0) {
            const embed = new EmbedBuilder()
                .setTitle(`${config.EMOJIS.ERROR} Error`)
                .setDescription(messages.QUEUE_EMPTY)
                .setColor(config.COLORS.ERROR);
            return await message.reply({ embeds: [embed] });
        }

        player.queue.clear();

        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.SUCCESS} Queue Cleared`)
            .setDescription(messages.QUEUE_CLEARED)
            .setColor(config.COLORS.SUCCESS);
        await message.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Clear command error:', error);
        const embed = new EmbedBuilder()
            .setTitle(`${config.EMOJIS.ERROR} Error`)
            .setDescription(messages.ERROR_OCCURRED)
            .setColor(config.COLORS.ERROR);
        await message.reply({ embeds: [embed] });
    }
}

async function handleRemoveCommand(message, args, guildSettings) {
    const embed = new EmbedBuilder()
        .setTitle(`${config.EMOJIS.WARNING} Not Implemented`)
        .setDescription('यह command अभी available नहीं है!')
        .setColor(config.COLORS.WARNING);
    await message.reply({ embeds: [embed] });
}

async function handleMoveCommand(message, args, guildSettings) {
    const embed = new EmbedBuilder()
        .setTitle(`${config.EMOJIS.WARNING} Not Implemented`)
        .setDescription('यह command अभी available नहीं है!')
        .setColor(config.COLORS.WARNING);
    await message.reply({ embeds: [embed] });
}

async function handleAutoplayCommand(message, guildSettings) {
    const embed = new EmbedBuilder()
        .setTitle(`${config.EMOJIS.WARNING} Not Implemented`)
        .setDescription('यह command अभी available नहीं है!')
        .setColor(config.COLORS.WARNING);
    await message.reply({ embeds: [embed] });
}

module.exports = {
    handlePlayCommand,
    handleSkipCommand,
    handleStopCommand,
    handleQueueCommand,
    handleStatusCommand,
    handleHelpCommand,
    handlePauseCommand,
    handleResumeCommand,
    handleVolumeCommand,
    handleJoinCommand,
    handleLeaveCommand,
    handleLoopCommand,
    handleShuffleCommand,
    handleClearCommand,
    handleRemoveCommand,
    handleMoveCommand,
    handleNowPlayingCommand,
    handleAutoplayCommand
};
