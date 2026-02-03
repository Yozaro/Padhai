const { REST, Routes, SlashCommandBuilder } = require('discord.js');
require('dotenv').config();

const commands = [
  new SlashCommandBuilder()
    .setName('assign')
    .setDescription('Assign users to Blue and Green columns')
    .addUserOption(option => 
      option.setName('user_blue').setDescription('The user for the Blue column').setRequired(true))
    .addUserOption(option => 
      option.setName('user_green').setDescription('The user for the Green column').setRequired(true))
    .addStringOption(option =>
      option.setName('subject').setDescription('Name of the subject (e.g., Physics)').setRequired(true)),

  new SlashCommandBuilder()
    .setName('setchapters')
    .setDescription('⚠️ REPLACE list. Use a file OR text.')
    .addAttachmentOption(option => option.setName('file').setDescription('Upload a .txt file with chapters'))
    .addStringOption(option => option.setName('list').setDescription('Or paste text directly')),

  new SlashCommandBuilder()
    .setName('appendchapters')
    .setDescription('Add to list. Use a file OR text.')
    .addAttachmentOption(option => option.setName('file').setDescription('Upload a .txt file with chapters'))
    .addStringOption(option => option.setName('list').setDescription('Or paste text directly')),

  new SlashCommandBuilder()
    .setName('addchapter')
    .setDescription('Add a single chapter to the end')
    .addStringOption(option => option.setName('name').setDescription('Chapter Name').setRequired(true)),

  new SlashCommandBuilder()
    .setName('done')
    .setDescription('Mark a chapter as complete')
    .addIntegerOption(option => 
      option.setName('chapter_number').setDescription('The number of the chapter').setRequired(true)),

  new SlashCommandBuilder()
    .setName('undone')
    .setDescription('Mark a chapter as incomplete')
    .addIntegerOption(option => 
      option.setName('chapter_number').setDescription('The number of the chapter').setRequired(true)),

  new SlashCommandBuilder()
    .setName('alter')
    .setDescription('Rename a specific chapter')
    .addIntegerOption(option => 
      option.setName('chapter_number').setDescription('The number of the chapter').setRequired(true))
    .addStringOption(option => 
      option.setName('new_name').setDescription('The new name for this chapter').setRequired(true)),

  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('⚠️ Delete ALL chapters and progress for this channel'),

  new SlashCommandBuilder()
    .setName('refresh')
    .setDescription('Reposts the progress board'),

  new SlashCommandBuilder()
    .setName('help')
    .setDescription('Shows the user guide and list of commands'),
]
.map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log('Started refreshing application (/) commands.');

    await rest.put(
      Routes.applicationCommands(process.env.CLIENT_ID),
      { body: commands },
    );

    console.log('Successfully reloaded application (/) commands.');
  } catch (error) {
    console.error(error);
  }
})();
