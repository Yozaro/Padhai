const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');
const express = require('express');
const db = require('./database');
const path = require('path');
const https = require('https'); 
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Auth
const checkAuth = (req, res, next) => {
    const token = req.headers['authorization'];
    if (token === process.env.ADMIN_PASSWORD) return next();
    res.status(401).send('Unauthorized');
};

// API Routes
app.post('/api/login', (req, res) => {
    const { password } = req.body;
    if (password === process.env.ADMIN_PASSWORD) res.json({ token: password });
    else res.status(401).send('Invalid');
});

app.get('/api/channels', checkAuth, (req, res) => res.json(db.getAllChannels()));
app.get('/api/chapters/:id', checkAuth, (req, res) => res.json(db.getChapters(req.params.id)));

app.put('/api/chapters/:id', checkAuth, async (req, res) => {
    const channelId = req.params.id;
    const chapters = parseChapterList(req.body.list, 1);
    db.setChapters(channelId, chapters);
    await updateDiscordBoard(channelId);
    res.json({ success: true });
});

app.post('/api/chapters/:id', checkAuth, async (req, res) => {
    const channelId = req.params.id;
    const maxNum = db.getMaxChapterNumber(channelId);
    const chapters = parseChapterList(req.body.list, maxNum + 1);
    db.addChapters(channelId, chapters);
    await updateDiscordBoard(channelId);
    res.json({ success: true });
});

app.delete('/api/chapters/:id', checkAuth, async (req, res) => {
    const channelId = req.params.id;
    db.clearChapters(channelId);
    await updateDiscordBoard(channelId);
    res.json({ success: true });
});

app.patch('/api/chapters/:id/:number', checkAuth, async (req, res) => {
    const channelId = req.params.id;
    const number = parseInt(req.params.number);
    db.updateChapterTitle(channelId, number, req.body.title);
    await updateDiscordBoard(channelId);
    res.json({ success: true });
});

app.patch('/api/channels/:id/icons', checkAuth, async (req, res) => {
    const channelId = req.params.id;
    const { blue_icon, green_icon, blue_header, green_header, table_style } = req.body;
    db.updateChannelIcons(channelId, blue_icon, green_icon, blue_header, green_header, table_style);
    await updateDiscordBoard(channelId);
    res.json({ success: true });
});

app.delete('/api/channels/:id', checkAuth, async (req, res) => {
    db.deleteChannel(req.params.id);
    res.json({ success: true });
});

app.listen(PORT, () => console.log(`Web server running on port ${PORT}`));

// --- Discord Bot ---
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.once('ready', () => console.log(`Logged in as ${client.user.tag}`));

// Helper: Parse List
function parseChapterList(listText, startNumber = 1) {
    if (!listText) return [];
    const lines = listText.split(/\r?\n|\\n|\/n/).filter(line => line.trim() !== '');
    const chapters = [];
    let currentNumber = startNumber;
    lines.forEach(line => {
        let title = line.trim();
        const match = title.match(/^(\d+)[\.\)\s]\s*(.+)$/);
        if (match) title = match[2].trim();
        chapters.push({ number: currentNumber++, title });
    });
    return chapters;
}

// Helper: Download File
async function fetchFileContent(url) {
    return new Promise((resolve, reject) => {
        https.get(url, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve(data));
        }).on('error', reject);
    });
}

// --- STYLE GENERATOR ---
function generateTable(rows, style) {
    // rows is array of [col1, col2, col3]
    // We assume col1 is wide (Chapter), col2/3 are icons
    const MAX_WIDTH = 22;
    
    const styles = {
        // 1. Double
        double: { tl: '╔', tm: '╦', tr: '╗', ml: '╠', mm: '╬', mr: '╣', bl: '╚', bm: '╩', br: '╝', v: '║', h: '═' },
        // 2. Rounded
        rounded: { tl: '╭', tm: '┬', tr: '╮', ml: '├', mm: '┼', mr: '┤', bl: '╰', bm: '┴', br: '╯', v: '│', h: '─' },
        // 5. Minimalist
        minimalist: { no_vertical: true, h: '─', v: ' ' },
        // 6. Horizontal
        horizontal: { no_vertical: true, h: '─', v: ' ', sep: '─' },
        // 7. Vertical (Default)
        vertical: { tl: ' ', tm: '│', tr: ' ', ml: ' ', mm: '│', mr: ' ', bl: ' ', bm: '│', br: ' ', v: '│', h: ' ' },
        // 8. Invisible
        invisible: { no_border: true },
        // 9. Dashed
        dashed: { tl: '┌', tm: '┬', tr: '┐', ml: '├', mm: '┼', mr: '┤', bl: '└', bm: '┴', br: '┘', v: '┊', h: '┄' }
    };

    const s = styles[style] || styles['vertical'];
    let output = [];

    // Helper to pad text
    const pad = (text, width) => text + ' '.repeat(Math.max(0, width - text.length));

    if (style === 'invisible') {
        rows.forEach(r => output.push(`${pad(r[0], MAX_WIDTH)}   ${r[1]}   ${r[2]}`));
        return output.join('\n');
    }

    if (style === 'minimalist' || style === 'horizontal') {
        const line = s.h.repeat(MAX_WIDTH + 8);
        rows.forEach((r, i) => {
            if (i === 0) { // Header
                if (style === 'horizontal') output.push(r[0]); // Horizontal style often has header outside or simple
                else output.push(`${pad(r[0], MAX_WIDTH)}  ${r[1]}  ${r[2]}`);
                output.push(line);
            } else {
                output.push(`${pad(r[0], MAX_WIDTH)}  ${r[1]}  ${r[2]}`);
                if (style === 'horizontal') output.push(line);
            }
        });
        return output.join('\n');
    }

    // Grid Styles (Double, Rounded, Vertical, Dashed)
    const top = `${s.tl}${s.h.repeat(MAX_WIDTH + 1)}${s.tm}${s.h.repeat(2)}${s.tm}${s.h.repeat(2)}${s.tr}`;
    const mid = `${s.ml}${s.h.repeat(MAX_WIDTH + 1)}${s.mm}${s.h.repeat(2)}${s.mm}${s.h.repeat(2)}${s.mr}`;
    const bot = `${s.bl}${s.h.repeat(MAX_WIDTH + 1)}${s.bm}${s.h.repeat(2)}${s.bm}${s.h.repeat(2)}${s.br}`;

    if (style !== 'vertical') output.push(top);
    
    rows.forEach((r, i) => {
        output.push(`${s.v} ${pad(r[0], MAX_WIDTH)}${s.v}${r[1]}${s.v}${r[2]}${s.v}`);
        
        if (i === 0 && style !== 'vertical') output.push(mid);
    });

    if (style !== 'vertical') output.push(bot);
    return output.join('\n');
}


function generateProgressEmbed(channelId) {
    const config = db.getChannelConfig(channelId);
    if (!config) return null;

    const chapters = db.getChapters(channelId);
    const completions = db.getCompletions(channelId);
    const compMap = new Set();
    completions.forEach(c => compMap.add(`${c.chapter_number}_${c.color}`));

    const blueIcon = config.blue_icon || '🔵';
    const greenIcon = config.green_icon || '🟢';
    const blueHeader = config.blue_header || '👤';
    const greenHeader = config.green_header || '👤';
    const tableStyle = config.table_style || 'vertical';

    // Prepare Data Rows
    let rows = [];
    rows.push(['Chapter', blueHeader, greenHeader]); // Header

    if (chapters.length === 0) {
        rows.push(['(No chapters set)', '', '']);
    } else {
        const MAX_LEN = 22; 
        chapters.forEach(ch => {
            let title = `${ch.number}. ${ch.title.trim()}`;
            if (title.length > MAX_LEN) title = title.substring(0, MAX_LEN - 3) + "...";
            
            const b = compMap.has(`${ch.number}_blue`) ? blueIcon : '⚪';
            const g = compMap.has(`${ch.number}_green`) ? greenIcon : '⚪';
            rows.push([title, b, g]);
        });
    }

    const tableStr = generateTable(rows, tableStyle);

    return new EmbedBuilder()
        .setColor(0x0099FF)
        .setTitle(`📚 ${config.subject || 'Subject'} Progress`)
        .setDescription(
            `**Blue:** <@${config.blue_user_id}> (Uses ${blueIcon})\n` +
            `**Green:** <@${config.green_user_id}> (Uses ${greenIcon})\n\n` +
            `Use \`/done [number]\` to mark complete.\n` +
            '```\n' + tableStr + '\n```'
        )
        .setTimestamp();
}

// Helper: Update Board on Discord
async function updateDiscordBoard(channelId) {
    const config = db.getChannelConfig(channelId);
    if (!config) return; 

    try {
        const channel = await client.channels.fetch(channelId);
        const embed = generateProgressEmbed(channelId);
        
        if (config.board_message_id) {
            try {
                const message = await channel.messages.fetch(config.board_message_id);
                await message.edit({ embeds: [embed] });
                return; 
            } catch (err) { console.log(`Board missing in ${channelId}`); }
        }
        const newMessage = await channel.send({ embeds: [embed] });
        db.setBoardMessageId(channelId, newMessage.id);
    } catch (err) { console.log(`Error updating ${channelId}: ${err.message}`); }
}

// --- Command Handling ---
client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;
    const { commandName } = interaction;
    const channelId = interaction.channelId;

    if (commandName === 'assign') {
        const blueUser = interaction.options.getUser('user_blue');
        const greenUser = interaction.options.getUser('user_green');
        const subject = interaction.options.getString('subject');
        db.setChannelConfig(channelId, blueUser.id, greenUser.id, subject);
        await interaction.reply({ content: `✅ Setup complete for **${subject}**!`, ephemeral: false });
    }
    else if (commandName === 'setchapters' || commandName === 'appendchapters') {
        await interaction.deferReply({ ephemeral: true });
        const file = interaction.options.getAttachment('file');
        const text = interaction.options.getString('list');
        let listContent = '';
        if (file) {
            if (!file.name.endsWith('.txt')) return interaction.editReply('❌ .txt only');
            try { listContent = await fetchFileContent(file.url); } catch { return interaction.editReply('❌ Error'); }
        } else listContent = text || '';
        
        const isAppend = commandName === 'appendchapters';
        const maxNum = isAppend ? db.getMaxChapterNumber(channelId) : 0;
        const chapters = parseChapterList(listContent, maxNum + 1);
        
        if (chapters.length === 0) return interaction.editReply('❌ No chapters');
        if (isAppend) db.addChapters(channelId, chapters);
        else db.setChapters(channelId, chapters);
        
        await updateDiscordBoard(channelId);
        await interaction.editReply(`✅ ${isAppend ? 'Appended' : 'Set'} ${chapters.length} chapters.`);
    }
    else if (commandName === 'addchapter') {
        const name = interaction.options.getString('name');
        const maxNum = db.getMaxChapterNumber(channelId);
        db.addChapters(channelId, [{ number: maxNum + 1, title: name }]);
        await updateDiscordBoard(channelId);
        await interaction.reply({ content: `✅ Added: ${name}`, ephemeral: true });
    }
    else if (commandName === 'done' || commandName === 'undone') {
        const number = interaction.options.getInteger('chapter_number');
        const userId = interaction.user.id;
        const config = db.getChannelConfig(channelId);
        if (!config) return interaction.reply({ content: '⚠️ Not configured', ephemeral: true });

        let color = null;
        if (userId === config.blue_user_id) color = 'blue';
        else if (userId === config.green_user_id) color = 'green';
        else return interaction.reply({ content: '❌ Not assigned', ephemeral: true });

        if (commandName === 'done') db.addCompletion(channelId, number, color);
        else db.removeCompletion(channelId, number, color);
        
        await updateDiscordBoard(channelId);
        await interaction.reply({ content: 'Updated.', ephemeral: true });
    }
    else if (commandName === 'alter') {
        db.updateChapterTitle(channelId, interaction.options.getInteger('chapter_number'), interaction.options.getString('new_name'));
        await updateDiscordBoard(channelId);
        await interaction.reply({ content: 'Updated.', ephemeral: true });
    }
    else if (commandName === 'clear') {
        db.clearChapters(channelId);
        await updateDiscordBoard(channelId);
        await interaction.reply('🗑️ Cleared.');
    }
    else if (commandName === 'refresh') {
        await updateDiscordBoard(channelId);
        await interaction.reply({ content: 'Refreshed.', ephemeral: true });
    }
    else if (commandName === 'help') {
        const helpEmbed = new EmbedBuilder()
          .setColor(0x00FF00)
          .setTitle('📚 Study Tracker Bot Guide')
          .setDescription('Track your study progress collaboratively! Use the **Web Dashboard** for easy management.')
          .addFields(
            { 
                name: '🛠️ Setup', 
                value: '`/assign user_blue:@You user_green:@Friend subject:Name`\nSets up the channel. Do this first!' 
            },
            { 
                name: '📝 Managing Chapters', 
                value: '`/setchapters file:[upload]` or `/setchapters list:[text]`\nCreates the list (Replaces old one).\n`/appendchapters` - Add to the end.\n`/addchapter name:Title` - Add just one.' 
            },
            { 
                name: '✅ Tracking Progress', 
                value: '`/done chapter_number:1` - Mark complete.\n`/undone chapter_number:1` - Unmark.' 
            },
            { 
                name: '🌐 Web Dashboard', 
                value: 'Go to the bot URL to:\n• Edit chapter names (click ✏️)\n• Change icons (🔵/🦁)\n• Change table styles' 
            }
          );
        
        await interaction.reply({ embeds: [helpEmbed], ephemeral: false });
    }
});

client.login(process.env.DISCORD_TOKEN);