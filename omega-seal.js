// VERSION
const VERSION = "1.11.0";

// IMPORTS
const { fApiKey, fAppId, fAuthDomain, fDatabaseURL, fMessagingSenderId, fProjectId, fStorageBucket, token } = require("./config.json");
const { ActivityType, AuditLogEvent, ChannelFlags, Client, EmbedBuilder, GatewayIntentBits, InteractionType, MessageFlags, PermissionFlagsBits } = require("discord.js");
const { initializeApp } = require("firebase/app");
const { getDatabase, onValue, push, ref, set } = require("firebase/database");
const { transit_realtime } = require("gtfs-realtime-bindings");
const SpeedTest = require("@cloudflare/speedtest").default;
const MathJax = require("mathjax");
const sharp = require("sharp");

// (HOPEFULLY TEMPORARY) FIX FOR GRT GTFS REQUESTS
const tls = require("node:tls");
tls.DEFAULT_CIPHERS += ":!DH:!DHE";

// (HOPEFULLY TEMPORARY) FIX FOR CLOUDFLARE SPEEDTEST, provided by Gemini
if (typeof window === "undefined") {
	global.window = {
		location: {
			origin: "https://speed.cloudflare.com",
		},
	};
}

// FIREBASE CONFIGURATION & INITIAL DATABASE STUFF
const firebaseConfig = {
	apiKey: fApiKey,
	authDomain: fAuthDomain,
	databaseURL: fDatabaseURL,
	projectId: fProjectId,
	storageBucket: fStorageBucket,
	messagingSenderId: fMessagingSenderId,
	appId: fAppId,
};
initializeApp(firebaseConfig);
const db = getDatabase();
const botStatusRef = ref(db, "omega-seal/status");
const botContactFormMessagesRef = ref(db, "omega-seal/contact-form-messages");
const wordleleleWordRef = ref(db, "wordlelele/word");

// MAKE THE CLIENT
const client = new Client({
	intents: [GatewayIntentBits.DirectMessages, GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
	presence: { activities: [{ type: ActivityType.Watching, name: "ite.fyi/bot" }] },
});

// START THE CLIENT & MAKE THE MATHJAX INSTANCE
let startTime = 0;
let mathJaxInstance;
client.login(token);
client.once("clientReady", async () => {
	// LOG
	startTime = Date.now();
	console.log(`\x1b[32mOmega Seal is now online with ${mentionResponses.length} general and ${specialResponses.length} "action complete" mention responses!\x1b[37m\n`);
	client.users.fetch("390612175137406978").then((user) => {
		user.send(`## <:ss5:1120342653259759686> [Omega Seal](https://pinniped.page/omega-seal) is now online! <:ss5:1120342653259759686>\n-# v${VERSION} @ ${startTime} = <t:${Math.round(startTime / 1000)}:R>`);
	});

	// START MATHJAX
	console.log("\x1b[33m----- MATHJAX -----\x1b[37m");
	mathJaxInstance = await MathJax.init({
		loader: { load: ["input/tex", "output/svg", "[tex]/color", "[tex]/ams"] },
		tex: { packages: { "[+]": ["color", "ams"] } },
		svg: { fontCache: "none" },
	});
	console.log("\x1b[33m-------------------\x1b[37m\n");

	// BEGIN DATABASE LISTENERS
	statusListener();
	contactFormMessagesListener();
	wordleleleListener();

	// UPDATE GUILD MEMBER CACHE
	updateMembers();
});

// REGION LIST ("THE SQUARE")
const regions = ["dark-red", "red", "orange", "dark-yellow", "yellow", "gold", "lime", "green", "dark-green", "olive", "teal", "turquoise", "light-blue", "cyan", "blue", "dark-blue", "magenta", "fuchsia", "pink", "lavender", "violet", "purple"];

// ROLE LIST ("THE SQUARE")
const roles = [
	"998315343753789552",
	"998314840785420309",
	"998315847288377455",
	"998316318786854993",
	"998316074762256515",
	"998317045684904038",
	"998316871122161784",
	"998316954253262939",
	"998316961094176839",
	"998316966454505624",
	"998316971823206421",
	"998316981088440341",
	"998316992593412156",
	"998316986650079312",
	"998317000117993542",
	"998317005105008783",
	"998317015334924471",
	"998317021450223747",
	"998317010729570424",
	"998317027364175872",
	"998317032804200539",
	"998317040538497044",
];

// FORUM LIST (/tag)
const allowedForumChannels = ["1460109477486268638", "1460119585461112894", "1461442205557457079", "1490825228472025340", "1574536280602058936", "1577015955761008660"];

// RESPOND TO SLASH COMMANDS
client.on("interactionCreate", async (interaction) => {
	if (interaction.type !== InteractionType.ApplicationCommand) return;
	const { commandName } = interaction;

	// "/embed" - generate a custom embed
	if (commandName === "embed") {
		try {
			const title = interaction.options.getString("title");
			const description = interaction.options.getString("description");
			let colour = interaction.options.getString("colour");

			if (colour) {
				if (!/^#?[0-9A-Fa-f]{6}$/.test(colour)) {
					await interaction.reply({
						content: `:warning: \`${colour}\` is not a valid [hex code](https://en.wikipedia.org/wiki/Web_colors#Hex_triplet) as described by \`^#?[0-9A-Fa-f]{6}$\`.`,
						flags: [MessageFlags.Ephemeral, MessageFlags.SuppressEmbeds],
					});
					logMessage(interaction, `${title} & ${description} & ${colour} (invalid colour)`);
					return;
				}
			} else colour = randomHex();

			const embed = new EmbedBuilder().setTitle(title).setDescription(description).setColor(colour);
			await interaction.reply({ embeds: [embed] });

			logMessage(interaction, `${title} & ${description} & ${colour}`);
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}

	// "/explode" - special text emphasis
	if (commandName === "explode") {
		try {
			const text = interaction.options.getString("text");
			const newText = text.split("").join(" ");

			await interaction.reply(newText);
			logMessage(interaction, newText);
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}

	// "/help" - help message
	if (commandName === "help") {
		try {
			await interaction.reply({
				content: `:palm_up_hand: **This might help.**\n> [documentation/about](https://pinniped.page/projects/omega-seal) | [The Square](https://pinniped.page/projects/the-square) | [bot status](https://pinniped.page/status#DISCORD-BOT) | [GitHub repository](https://github.com/ObsidianSeal/Omega-Seal-The-Square) | [support via Seal Squad](https://ite.fyi/ss) | [if all else fails, contact me](https://pinniped.page/contact)\n-# <@960236750830194688> v${VERSION}`,
				flags: MessageFlags.SuppressEmbeds,
			});

			logMessage(interaction, "pinniped.page/omega-seal");
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}

	// "/ion" - see when the next ION trains are coming to UW station
	if (commandName === "ion") {
		try {
			await interaction.deferReply();

			let southboundTime = Infinity;
			let northboundTime = Infinity;

			let southboundGradeCrossingTime = Infinity;
			let northboundGradeCrossingTime = Infinity;

			let southboundGradeCrossingTimeOffset = 50;
			let northboundGradeCrossingTimeOffset = 10;

			const request = new Request("https://webapps.regionofwaterloo.ca/api/grt-routes/api/tripupdates/2");
			const response = await fetch(request);
			const feed = transit_realtime.FeedMessage.decode(new Uint8Array(await response.arrayBuffer()));

			for (let i = 0; i < feed.entity.length; i++) {
				if (feed.entity[i].tripUpdate.trip.routeId == "301") {
					for (let j = 0; j < feed.entity[i].tripUpdate.stopTimeUpdate.length; j++) {
						if (feed.entity[i].tripUpdate.stopTimeUpdate[j].stopId == "6004") {
							if (Object.keys(feed.entity[i].tripUpdate.stopTimeUpdate[j]).includes("arrival")) {
								if (Object.keys(feed.entity[i].tripUpdate.stopTimeUpdate[j].arrival).includes("time")) {
									let time = feed.entity[i].tripUpdate.stopTimeUpdate[j].arrival.time.low;
									let gradeCrossingTime = time - southboundGradeCrossingTimeOffset;

									if (time < southboundTime && time > Math.floor(Date.now() / 1000)) {
										southboundTime = time;
									}
									if (gradeCrossingTime < southboundGradeCrossingTime && gradeCrossingTime > Math.floor(Date.now() / 1000)) {
										southboundGradeCrossingTime = gradeCrossingTime;
									}
								}
							}
						}
						if (feed.entity[i].tripUpdate.stopTimeUpdate[j].stopId == "6120") {
							if (Object.keys(feed.entity[i].tripUpdate.stopTimeUpdate[j]).includes("arrival")) {
								if (Object.keys(feed.entity[i].tripUpdate.stopTimeUpdate[j].arrival).includes("time")) {
									let time = feed.entity[i].tripUpdate.stopTimeUpdate[j].arrival.time.low;
									let gradeCrossingTime = time - northboundGradeCrossingTimeOffset;

									if (time < northboundTime && time > Math.floor(Date.now() / 1000)) {
										northboundTime = time;
									}
									if (gradeCrossingTime < northboundGradeCrossingTime && gradeCrossingTime > Math.floor(Date.now() / 1000)) {
										northboundGradeCrossingTime = gradeCrossingTime;
									}
								}
							}
						}
					}
				}
			}

			replyText = `## :station: ION arrivals :station:\n-# to University of Waterloo Station\n- SOUTHBOUND: not in service\n- NORTHBOUND: not in service\n-# if you think this is incorrect, please confirm with GRT before reporting this as an error`;

			if (southboundTime != Infinity && northboundTime != Infinity) {
				replyText = `## :station: ION arrivals :station:\n-# to University of Waterloo Station\n- SOUTHBOUND: <t:${southboundTime}:R> (${formatTime(new Date(southboundTime * 1000))})\n- NORTHBOUND: <t:${northboundTime}:R> (${formatTime(
					new Date(northboundTime * 1000),
				)})\n-# theoretical & roughly estimated Transit Plaza grade crossing activation time: <t:${Math.min(
					southboundGradeCrossingTime,
					northboundGradeCrossingTime,
				)}:R> (${formatTime(new Date(Math.min(southboundGradeCrossingTime, northboundGradeCrossingTime) * 1000))})`;
			}
			if (southboundTime != Infinity && northboundTime == Infinity) {
				replyText = `## :station: ION arrivals :station:\n-# to University of Waterloo Station\n- SOUTHBOUND: <t:${southboundTime}:R> (${formatTime(
					new Date(southboundTime * 1000),
				)})\n- NORTHBOUND: not in service\n-# theoretical & roughly estimated Transit Plaza grade crossing activation time: <t:${Math.min(
					southboundGradeCrossingTime,
					northboundGradeCrossingTime,
				)}:R> (${formatTime(new Date(Math.min(southboundGradeCrossingTime, northboundGradeCrossingTime) * 1000))})`;
			}
			if (southboundTime == Infinity && northboundTime != Infinity) {
				replyText = `## :station: ION arrivals :station:\n-# to University of Waterloo Station\n- SOUTHBOUND: not in service\n- NORTHBOUND: <t:${northboundTime}:R> (${formatTime(
					new Date(northboundTime * 1000),
				)})\n-# theoretical & roughly estimated Transit Plaza grade crossing activation time: <t:${Math.min(
					southboundGradeCrossingTime,
					northboundGradeCrossingTime,
				)}:R> (${formatTime(new Date(Math.min(southboundGradeCrossingTime, northboundGradeCrossingTime) * 1000))})`;
			}

			await interaction.editReply(replyText);
			logMessage(interaction, `${southboundTime}, ${northboundTime}`);
		} catch (error) {
			errorMessage(interaction, error, true);
		}
	}

	// "/join" - join a region of The Square
	if (commandName === "join") {
		try {
			const string = interaction.options.getString("region").toLowerCase().replaceAll(/ /g, "");

			if (!interaction.inGuild() || interaction.guild.id != "755782483588677653") {
				await interaction.reply({
					content: `:warning: This command is only available in [**Seal Squad**](https://pinniped.page/discord), Obsidian_Seal’s public Discord server.`,
					flags: [MessageFlags.Ephemeral, MessageFlags.SuppressEmbeds],
				});
				logMessage(interaction, `!!! (not Seal Squad)`);
				return;
			}

			let member = interaction.member;

			if (regions.includes(string)) {
				roles.forEach((id) => {
					if (member.roles.cache.has(id)) {
						let role = member.guild.roles.cache.find((role) => role.id === id);
						member.roles.remove(role);
					}
				});

				let role = member.guild.roles.cache.find((role) => role.id === roles[regions.indexOf(string)]);
				member.roles.add(role);

				await interaction.reply({
					content: `:grin: You are now a <@&${role.id}>!\n-# learn more about your region at [pinniped.page/the-square#${string}](https://pinniped.page/projects/the-square#${string})`,
					flags: MessageFlags.SuppressEmbeds,
				});
			} else {
				await interaction.reply({
					content: `:warning: \`${string}\` is not one of [**The Square**](https://pinniped.page/projects/the-square)’s regions. Visit [pinniped.page/the-square](https://pinniped.page/projects/the-square) for more information.`,
					flags: [MessageFlags.Ephemeral, MessageFlags.SuppressEmbeds],
				});
				logMessage(interaction, `??? (${string})`);
				return;
			}

			logMessage(interaction, `${string}`);
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}

	// "/leave" - leave The Square
	if (commandName === "leave") {
		try {
			if (!interaction.inGuild() || interaction.guild.id != "755782483588677653") {
				await interaction.reply({
					content: `:warning: This command is only available in [**Seal Squad**](https://pinniped.page/discord), Obsidian_Seal’s public Discord server.`,
					flags: [MessageFlags.Ephemeral, MessageFlags.SuppressEmbeds],
				});
				logMessage(interaction, `!!! (not Seal Squad)`);
				return;
			}

			let member = interaction.member;
			let role, region;

			roles.forEach((id) => {
				if (member.roles.cache.has(id)) {
					role = member.guild.roles.cache.find((role) => role.id === id);
					member.roles.remove(role);
					region = regions[roles.indexOf(id)];
				}
			});

			if (region == null) {
				await interaction.reply({
					content: `:warning: You have to join [**The Square**](https://pinniped.page/projects/the-square) before you can leave! Visit [pinniped.page/the-square](https://pinniped.page/projects/the-square) for more information.`,
					flags: [MessageFlags.Ephemeral, MessageFlags.SuppressEmbeds],
				});
				logMessage(interaction, `!!! (not in The Square)`);
				return;
			}

			await interaction.reply(`:pensive: You are no longer a <@&${role.id}>.\n-# please note that you can move regions without leaving The Square, just use \`/join\``);
			logMessage(interaction, `${region}`);
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}

	// "/math" - render LaTeX
	if (commandName === "math") {
		try {
			await interaction.deferReply();
			const latex = interaction.options.getString("latex");
			const buffer = await generateMathPNG(latex);
			if (!buffer) throw new Error("no image was provided by MathJax, please report this bug immediately");
			await interaction.editReply({ files: [{ attachment: buffer, name: "math.png" }] });
			logMessage(interaction, latex);
		} catch (error) {
			errorMessage(interaction, error, true);
		}
	}

	// "/metar" - get a METAR report from a specified airport
	if (commandName === "metar") {
		try {
			const airport = interaction.options.getString("airport").toUpperCase();

			if (!/^[A-Z]{4}$/.test(airport)) {
				await interaction.reply({
					content: `:warning: \`${airport}\` is not a valid [ICAO airport code](https://en.wikipedia.org/wiki/ICAO_airport_code). Valid ICAO airport codes are described by \`^[A-Z]{4}$\`.`,
					flags: [MessageFlags.Ephemeral, MessageFlags.SuppressEmbeds],
				});
				logMessage(interaction, `??? (invalid ICAO airport code)`);
				return;
			}

			const requestURL = `https://aviationweather.gov/api/data/metar?ids=${airport}`;
			const request = new Request(requestURL);
			const response = await fetch(request);
			const text = await response.text();

			if (text == "") {
				await interaction.reply({
					content: `:airplane_small: There is no [METAR](https://en.wikipedia.org/wiki/METAR) data available for \`${airport}\`. Either that airport doesn’t exist or its METAR reports are not public. Sorry!`,
					flags: [MessageFlags.Ephemeral, MessageFlags.SuppressEmbeds],
				});
				logMessage(interaction, `!!! (no response)`);
				return;
			}

			await interaction.reply({
				content: `:airplane: Here is the latest [METAR](https://en.wikipedia.org/wiki/METAR) report for \`${airport}\`.\n-# source: [aviationweather.gov/api/data/metar?ids=${airport}](https://aviationweather.gov/api/data/metar?ids=${airport})\n-# learn how to decode: [weather.gov/media/wrh/mesowest/metar_decode_key.pdf](https://www.weather.gov/media/wrh/mesowest/metar_decode_key.pdf)\n\`\`\`${text}\`\`\``,
				flags: MessageFlags.SuppressEmbeds,
			});
			logMessage(interaction, text);
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}

	// "/music" - random song
	if (commandName === "music") {
		try {
			const requestURL = `https://pinniped.page/assets/json/playlists.json`;
			const request = new Request(requestURL);
			const response = await fetch(request);
			const responseJSON = await response.json();

			let playlists = responseJSON.music;
			let monthlyPlaylistNames = responseJSON.monthly;

			let playlist = monthlyPlaylistNames[Math.floor(Math.random() * monthlyPlaylistNames.length)];
			let track = playlists[playlist].tracks[Math.floor(Math.random() * 20)];
			let colour = randomHex();

			let description = `**:saxophone: TITLE:**\n${entitiesToText(track[0])}\n\n**:speaking_head: ARTIST:**\n${entitiesToText(track[1])}\n\n**:minidisc: ALBUM:**\n${entitiesToText(track[2])} (${track[3]})\n\n**:musical_note: PLAYLIST:**\n[${playlist.substring(4)}](https://music.youtube.com/playlist?list=${playlists[playlist].link}) @ [pinniped.page/playlists](https://pinniped.page/projects/playlists)\n-# added ${playlists[playlist].added} & updated ${playlists[playlist].updated}\n\n-# ${colour} — ${monthlyPlaylistNames.length} monthly playlists, ${monthlyPlaylistNames.length * 20} tracks`;
			if (track[3] == "unknown") {
				if (track[0] == "Circles" && track[1] == "Chilli Jesson" && track[2] == "Circles")
					description = `:(\n\n**:musical_note: PLAYLIST:**\n[${playlist.substring(4)}](https://music.youtube.com/playlist?list=${playlists[playlist].link}) @ [pinniped.page/playlists](https://pinniped.page/projects/playlists)\n-# added ${playlists[playlist].added} & updated ${playlists[playlist].updated}\n\n-# ${colour} — ${monthlyPlaylistNames.length} monthly playlists, ${monthlyPlaylistNames.length * 20} tracks`;
				else
					description = `**:floppy_disk: VIDEO TITLE:**\n${entitiesToText(track[0])}\n\n**:technologist: UPLOADER:**\n${entitiesToText(track[1])}\n\n**:musical_note: PLAYLIST:**\n[${playlist.substring(4)}](https://music.youtube.com/playlist?list=${playlists[playlist].link}) @ [pinniped.page/playlists](https://pinniped.page/projects/playlists)\n-# added ${playlists[playlist].added} & updated ${playlists[playlist].updated}\n\n-# ${colour} — ${monthlyPlaylistNames.length} monthly playlists, ${monthlyPlaylistNames.length * 20} tracks`;
			}

			const musicEmbed = new EmbedBuilder().setTitle("**RANDOM MUSIC RECOMMENDATION**").setDescription(description).setColor(colour);
			await interaction.reply({ embeds: [musicEmbed] });

			logMessage(interaction, track[0]);
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}

	// "/ping" - send latency information
	if (commandName === "ping") {
		try {
			let botPing = Date.now() - interaction.createdTimestamp;
			await interaction.deferReply();

			new SpeedTest().onFinish = async (results) => {
				try {
					let webSocketPing = client.ws.ping;

					await interaction.editReply(
						`:ping_pong: **Pong!**\n> - interaction received **${botPing}ms** after its creation\n> - Discord API websocket is reporting a latency of **${webSocketPing}ms**\n> - on a network with upload/download speeds of **${Math.round(results.getSummary().upload / 1000000)}Mbps** and **${Math.round(results.getSummary().download / 1000000)}Mbps**\n> - network latency is **${Math.round(results.getSummary().latency)}ms**\n> - went online <t:${Math.round(startTime / 1000)}:R>\n-# <@960236750830194688> v${VERSION}`,
					);

					logMessage(interaction, `${botPing}, ${webSocketPing}, ${Math.round(results.getSummary().upload / 1000000)}, ${Math.round(results.getSummary().upload / 1000000)}, ${Math.round(results.getSummary().latency)}`);
				} catch (error) {
					errorMessage(interaction, error, true);
				}
			};
		} catch (error) {
			errorMessage(interaction, error, true);
		}
	}

	// "/playlist" - get playlists link
	if (commandName === "playlist") {
		try {
			await interaction.reply(`:notes: <@390612175137406978>’s latest monthly playlist can be found at [ite.fyi/playlist](https://ite.fyi/playlist).`);
			logMessage(interaction, `ite.fyi/playlist`);
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}

	// "/populations" - regions of The Square, sorted by member count
	if (commandName === "populations") {
		try {
			if (!interaction.inGuild() || interaction.guild.id != "755782483588677653") {
				await interaction.reply({
					content: `:warning: This command is only available in [**Seal Squad**](https://pinniped.page/discord), Obsidian_Seal’s public Discord server.`,
					flags: [MessageFlags.Ephemeral, MessageFlags.SuppressEmbeds],
				});
				logMessage(interaction, `!!! (not Seal Squad)`);
				return;
			}

			let memberCounts = [];
			let memberTotal = 0;
			for (let i = 0; i < regions.length; i++) {
				const role = interaction.guild.roles.cache.find((role) => role.id === roles[i]);
				const memberCount = role.members.size;
				memberCounts.push([regions[i], memberCount]);
				memberTotal += memberCount;
			}
			memberCounts.sort(function (a, b) {
				return b[1] - a[1];
			});

			let regionListString = "";
			for (let i = 0; i < regions.length; i++) regionListString += `\n${i + 1}. \`${memberCounts[i][0]}\` **${memberCounts[i][1]}**`;

			await interaction.reply({
				content: `## :crown: The Square :crown:\n-# all 22 regions, sorted by member count (${memberTotal} total) ${regionListString}\n-# learn more about The Square at [pinniped.page/the-square](https://pinniped.page/projects/the-square)`,
				flags: MessageFlags.SuppressEmbeds,
			});
			logMessage(interaction, memberTotal);
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}

	// "/role" - role details
	if (commandName === "role") {
		try {
			if (interaction.inGuild()) {
				if (interaction.member.permissions.has(PermissionFlagsBits.ManageRoles)) {
					const role = interaction.options.getRole("role");
					const roleEmbed = new EmbedBuilder()
						.setTitle("**ROLE DETAILS**")
						.setDescription(
							`**:identification_card: NAME:**\n${role.name}\n\n**:people_holding_hands: MEMBER COUNT:**\n${role.members.size}\n\n**:art: COLOUR:**\n${role.hexColor}\n\n**:date: CREATED:**\n${formatDate(role.createdAt)} @ ${formatTime(role.createdAt)}\n\n-# ${role.id}`,
						)
						.setColor(role.hexColor);
					await interaction.reply({ embeds: [roleEmbed] });
					logMessage(interaction, role.id);
				} else {
					await interaction.reply({
						content: ":warning: You need the `MANAGE_ROLES` permission in this server to use this command.",
						flags: MessageFlags.Ephemeral,
					});
					logMessage(interaction, "insufficient permissions");
				}
			} else {
				await interaction.reply({
					content: ":warning: This command can only be run in servers. There are no roles in a DM.",
					flags: MessageFlags.Ephemeral,
				});
				logMessage(interaction, "!!! (DM; no roles)");
			}
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}

	// "/roles" - role leaderboard
	if (commandName === "roles") {
		try {
			if (interaction.inGuild()) {
				if (interaction.member.permissions.has(PermissionFlagsBits.ManageRoles)) {
					let filter = interaction.options.getString("filter");
					let roles;
					if (filter) {
						if (!/^#?[0-9A-Fa-f]{6}$/.test(filter)) {
							await interaction.reply({
								content: `:warning: \`${filter}\` is not a valid [hex code](https://en.wikipedia.org/wiki/Web_colors#Hex_triplet) as described by \`^#?[0-9A-Fa-f]{6}$\`.`,
								flags: [MessageFlags.Ephemeral, MessageFlags.SuppressEmbeds],
							});
							logMessage(interaction, `${filter} (invalid colour)`);
							return;
						} else {
							if (filter.length == 6) filter = "#" + filter;
							roles = interaction.guild.roles.cache.filter((role) => role.hexColor == filter);
						}
					} else {
						roles = interaction.guild.roles.cache;
					}

					let memberCounts = [];
					roles.forEach((role) => memberCounts.push([role.name, role.members.filter((member) => !member.user.bot).size]));
					memberCounts.sort(function (a, b) {
						return b[1] - a[1];
					});

					let roleLeaderboardString = "";
					for (let i = 0; i < memberCounts.length; i++) roleLeaderboardString += `\n${i + 1}. \`${memberCounts[i][0]}\` **${memberCounts[i][1]}**`;

					if (roleLeaderboardString == "") roleLeaderboardString = "\nno roles found";

					await interaction.reply(
						`## :people_holding_hands: role leaderboard :people_holding_hands:\n-# filter: \`${filter}\`${roleLeaderboardString}\n-# from ${interaction.guild.members.cache.filter((member) => !member.user.bot).size} server member${interaction.guild.members.cache.filter((member) => !member.user.bot).size != 1 ? "s" : ""}, excluding bots`,
					);
					logMessage(interaction, `${filter} >>> ${roles.size}`);
				} else {
					await interaction.reply({
						content: ":warning: You need the `MANAGE_ROLES` permission in this server to use this command.",
						flags: MessageFlags.Ephemeral,
					});
					logMessage(interaction, "insufficient permissions");
				}
			} else {
				await interaction.reply({
					content: ":warning: This command can only be run in servers. There are no roles in a DM.",
					flags: MessageFlags.Ephemeral,
				});
				logMessage(interaction, "!!! (DM; no roles)");
			}
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}

	// "/tag" - forum post tag editing, list
	if (commandName === "tag") {
		try {
			if (interaction.channel.type == 11 && interaction.channel.parent.type == 15) {
				if (allowedForumChannels.includes(interaction.channel.parent.id)) {
					if (interaction.channel.parent.availableTags.length > 0) {
						const subcommand = interaction.options.getSubcommand();
						if (subcommand == "list") {
							let list = "";
							for (let tag of interaction.channel.parent.availableTags)
								list += `- ${tag.emoji.name == null ? `<:${tag.emoji.name}:${tag.emoji.id}>` : tag.emoji.name} \`${tag.name}\` ${interaction.channel.appliedTags.includes(tag.id) ? "— :white_check_mark:" : ""}\n`;
							await interaction.reply(
								`## :label: applicable tags :label:\n-# ${interaction.channel.parent.availableTags.length} tag${interaction.channel.parent.availableTags.length == 1 ? "" : "s"} can be applied to posts in <#${interaction.channel.parent.id}>\n${list}-# next, use \`/tag add\` or \`/tag remove\``,
							);
							logMessage(interaction, `LIST — ${interaction.channel.parent.availableTags.length} tags, ${(list.match(/— :white_check_mark:/g) || []).length} applied`);
						}
						if (subcommand == "add" || subcommand == "remove") {
							const tagName = interaction.options.getString("tag");
							const tagExists = interaction.channel.parent.availableTags.find((tag) => tag.name.toLowerCase() == tagName.toLowerCase());

							if (tagExists) {
								let appliedTags = interaction.channel.appliedTags;
								let availableTags = [];
								for (let tag of interaction.channel.parent.availableTags) availableTags.push(tag.id);

								if (subcommand == "add") {
									if (appliedTags.includes(tagExists.id)) {
										await interaction.reply({
											content: `:warning: That tag has already been applied to this post! Use \`/tag list\` to see applied tags.`,
											flags: MessageFlags.Ephemeral,
										});
										logMessage(interaction, `ADD — ${tagName} (already applied)`);
									} else {
										if (appliedTags.length == 5) {
											await interaction.reply({
												content: `:warning: The maximum number of tags on a forum post (5) has been reached. Use \`/tag list\` to see applied tags.`,
												flags: MessageFlags.Ephemeral,
											});
											logMessage(interaction, `ADD — ${tagName} (too many tags)`);
										} else {
											await interaction.channel.setAppliedTags([...appliedTags, tagExists.id]);
											await interaction.reply(
												`:label: <@${interaction.user.id}> **__ADDED__** the ${tagExists.emoji.name == null ? `<:${tagExists.emoji.name}:${tagExists.emoji.id}>` : tagExists.emoji.name} \`${tagExists.name}\` tag to this forum post.\n-# ${appliedTags.length + 1}/5 tags, ${interaction.channel.parent.availableTags.length} available`,
											);
											logMessage(interaction, `ADD — ${tagName} (successfully added)`);
										}
									}
								}
								if (subcommand == "remove") {
									if (appliedTags.includes(tagExists.id)) {
										if (interaction.channel.parent.flags.has(ChannelFlags.RequireTag) && appliedTags.length == 1) {
											await interaction.reply({
												content: `:warning: This forum requires that all posts have at least one tag. Add another before removing this one. Use \`/tag list\` to see your options.`,
												flags: MessageFlags.Ephemeral,
											});
											logMessage(interaction, `REMOVE — ${tagName} (could not remove, at least one tag required)`);
										} else {
											await interaction.channel.setAppliedTags(appliedTags.filter((id) => id != tagExists.id));
											await interaction.reply(
												`:label: <@${interaction.user.id}> **__REMOVED__** the ${tagExists.emoji.name == null ? `<:${tagExists.emoji.name}:${tagExists.emoji.id}>` : tagExists.emoji.name} \`${tagExists.name}\` tag from this forum post.\n-# ${appliedTags.length - 1}/5 tags, ${interaction.channel.parent.availableTags.length} available`,
											);
											logMessage(interaction, `REMOVE — ${tagName} (successfully removed)`);
										}
									} else {
										await interaction.reply({
											content: `:warning: That tag has not been applied to this post! Use \`/tag list\` to see applied tags.`,
											flags: MessageFlags.Ephemeral,
										});
										logMessage(interaction, `REMOVE — ${tagName} (not applied)`);
									}
								}
							} else {
								await interaction.reply({
									content: `:warning: No such tag exists in this forum channel. Tags are case insensitive, but must otherwise be exact, minus the emoji. Use \`/tag list\` to get a list of this forum’s tags.`,
									flags: MessageFlags.Ephemeral,
								});
								logMessage(interaction, `ADD or REMOVE — ${tagName} (not found)`);
							}
						}
					} else {
						await interaction.reply({
							content: `:warning: There are no tags in this forum channel.`,
							flags: MessageFlags.Ephemeral,
						});
						logMessage(interaction, "any — (no tags)");
					}
				} else {
					await interaction.reply({
						content: `:warning: This command is disabled by default on a per-forum basis due to limitations in Discord’s permissions system. To enable it here, please get in touch.`,
						flags: MessageFlags.Ephemeral,
					});
					logMessage(interaction, "any — (not enabled)");
				}
			} else {
				await interaction.reply({ content: `:warning: This command is currently only available in \`PUBLIC_THREAD\` channels within \`GUILD_FORUM\` channels.`, flags: MessageFlags.Ephemeral });
				logMessage(interaction, "any — (unsupported channel type)");
			}
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}

	// "/text" - post a message to pinniped.page/text
	if (commandName === "text") {
		try {
			const text = interaction.options.getString("message");

			const date = new Date();
			let year = date.getFullYear();
			let month = date.getMonth() + 1;
			let day = date.getDate();
			let hours = date.getUTCHours();
			let minutes = date.getMinutes();

			if (month < 10) month = `0${month}`;
			if (day < 10) day = `0${day}`;

			const db = getDatabase();
			push(ref(db, "text"), {
				text: text,
				date: {
					year: year,
					month: month,
					day: day,
				},
				time: {
					hours: hours,
					minutes: minutes,
				},
			});

			await interaction.reply({
				content: ":pencil: Your message has been sent to [pinniped.page/text](https://pinniped.page/projects/text).",
				flags: MessageFlags.SuppressEmbeds,
			});
			logMessage(interaction, `${text}`);
		} catch (error) {
			errorMessage(interaction, error, false);
		}
	}
});

// WELCOME MESSAGES
client.on("guildMemberAdd", async (member) => {
	try {
		const memberID = member.id;
		const memberCount = member.guild.members.cache.filter((member) => !member.user.bot).size;

		const joinMessages = {
			"755782483588677653": [
				"755782484117160006",
				`## <:ss1:1120342644674019509> Welcome to Seal Squad <@${memberID}>! <:ss1:1120342644674019509>\n-# member #${memberCount}\n- please read the <#755785157562335324>\n- catch up on the latest <#755784977399939214> and watch some <#755816833671626963>\n- vote in <#763475121788157983> or make <#1244000694642540676>\n- and start chatting in the many channels!\n\n:identification_card: **Please get a role by joining The Square.**\n> use \`/join\` to join\n> use \`/help\` for help\n-# bot commands can be used in any of the CHAT channels`,
			],
			"1349764046274170930": [
				"1349764047234662503",
				`## <:cepc:1499489869364461832> Welcome to Civil Engineers’ Paradise <@${memberID}>! <:cepc:1499489869364461832>\n-# member #${memberCount}\n- MUTE <#1373444936799617054>\n- please read the <#1349772402808324168>\n- catch up on the latest <#1349772354389016627>\n- become familiar with the server <#1349772421355536406>\n- look at who else is here in the list of <#1349773357037650002>\n- and start chatting in the many channels!\n-# also, you should probably mute <#1373444936799617054>`,
			],
			"1440028630746005698": [
				"1440055859685232840",
				`## <:cive29:1440073698345357392> Welcome to CIVE ’29 <@${memberID}>! <:cive29:1440073698345357392>\n-# member #${memberCount} — congratulations on your successful <#1440055799333523496>\n- please read the <#1440044198148575385>\n- catch up on the latest <#1440044178448056382>\n- check out the <#1440044224782405633>\n- start chatting here in <#1440055859685232840> and then head over to the many other specific channels!`,
			],
			"1451787499109089497": [
				"1451787501378343075",
				`## <:afgcircle:1451795376750465144> Welcome to ALL FUN & GAMES <@${memberID}>! <:afgcircle:1451795376750465144>\n-# member #${memberCount}\n- please read the <#1451794710447525962>\n- catch up on the latest <#1451790467305050196>\n- check out the <#1451794754324136026>\n- say hi to everyone else here in <#1451787501378343075> and then head over to the many game-specific channels!\n-# <@390612175137406978> will verify your game ownership and apply the relevant roles — make sure you’re Steam friends`,
			],
			"1193403835272679424": [
				"1193403835914391557",
				`## <:ITEUWcircle:1461539681769488587> Welcome to [ITE UW](https://ite.fyi/ite-uw) <@${memberID}>! <:ITEUWcircle:1461539681769488587>\n-# member #${memberCount} — thank you for reading the <#1193403835914391553> and completing the verification process\n<#1193403835914391554> | <#1196501729873756290> | <#1197756926503686254>\n-# also, we recommend muting <#1461424829952426056>`,
			],
		};

		for (let serverID in joinMessages) {
			if (member.guild.id == serverID) {
				await client.channels.cache.get(joinMessages[serverID][0]).send(joinMessages[serverID][1]);
				otherLogMessage(`sent welcome message for member #${memberCount} in server ${serverID}`);
			}
		}
	} catch (error) {
		otherErrorMessage(error);
	}
});

// RESPOND TO MENTIONS
const mentionResponses = [
	// text
	"??",
	"!!",
	"hi",
	"hello",
	"hey there",
	"?!",
	":D",
	":)",
	":/",
	":|",
	"._.",
	"o.o",
	"0.o",
	"WHAT",
	"huh?",
	"yes",
	"no",
	"get silly, some say",
	"don’t be daft",
	"woah",
	"WOW",
	"excuse me",
	"mmmmmmm large celery",
	"you smell",
	"no thanks",
	"yes please",
	"...",
	"erm",
	"oops",
	"SKULL EMOJI",
	"actually no",
	"literally",
	"pause",
	":knife::knife::knife:",
	":fire:",
	":heart:",
	":thumbsup:",
	":skull:",
	":sob:",
	":saluting_face:",
	":yum:",
	":pensive:",
	":fearful:",
	":eyes:",
	"indubitably",
	"BASED",
	"100% agree",
	"100% disagree",
	"nope",
	"LET’S GO",
	"yippee",
	"YIPPEE",
	"oh em gee",
	"understandable have a nice day",
	":gun:",
	"true!",
	"what the freak",
	"go outside",
	"uninstall your operating system",
	"may your pillow always be cool",
	"yeah you’re getting banned",
	"can I see your manager",
	"false",
	"that’s nice dear",
	":ok:",
	"I love it",
	"fire",
	"I speak for the trees",
	"listen...",
	"please be quiet",
	"putting you on a list",
	"huge",
	"I don’t want anyone else From the hours of 12 to 12 I am not the least compelled By anyone but yourself Look at me, it makes me melt I know you wanna see me in hell, my love I’m dealing with the cards I’ve dealt While you’re dancing with somebody else\n\nWas it always in your plan to leave eventually? Because to me, there’s no one else that could make sense to me The last and final puzzle piece\n\nIn a room full of people, I look for you Would you avoid me or would you look for me too? Tell me, is our story through? (Through) Or do our hearts still beat in tune?\n\nI’ve never felt anything Like the love from my final days Why’d you wait To show me you could do it this way? Woo, I’ll never look at you, look at you the same We met in The Paris café I said, “Can I sit with you? Comment ça se fait?” My mistake If I’d known it would have been this way I’d never looked at you, looked in the first place\n\nWas it always in your plan to leave eventually? Because to me, there’s no one else that could make sense to me The last and final puzzle piece\n\nIn a room full of people, I look for you Would you avoid me or would you look for me too? Tell me, is our story through? (Through) Or do our hearts still beat in tune?\n\nMaybe I’m delusional And the way you act is usual Maybe in another world I won’t feel so unlovable (Unlovable) Oh (Unlovable)\n\nIn a room full of people, I look for you Would you avoid me or would you look for me too? Tell me, is our story through? (Through) Or do our hearts still beat in tune? In a room full of people, I look for you Would you avoid me or would you see me through? Tell me, is our story through? (Through) Or do our hearts still beat in tune?",
	"real",
	":person_doing_cartwheel:\n:manual_wheelchair: :person_golfing:",
	"please go touch grass",
	"replacing your service with a bus",
	"why",
	"you can’t be serious",
	"as a large language model...nah just kidding I’ll do it",
	"mmmmmmm...\nInstagram Reels",
	":bulb: idea",
	"bad idea",
	"what a great idea",
	"no more bike lanes for you",
	"You’re right to point that out! My mistake!",
	"Good afternoon, this is your 13:34 westbound Kitchener Line train making all station stops to Kitchener. My name is Omega Seal, your Customer Service Ambassador located in accessibility coach 2435 approximately in the middle of the train. On behalf of GO Transit and the operating crew, thank you for riding with us today. Our first station stop is Bloor, Bloor is our first station stop.",
	"begone",
	"not funny, didn’t laugh",
	"go to sleep",
	"-# I MUST NOT FEAR\n-# FEAR IS THE MIND-KILLER\n-# FEAR IS THE LITTLE-DEATH THAT BRINGS TOTAL OBLITERATION\n-# I WILL FACE MY FEAR\n-# I WILL PERMIT IT TO PASS OVER ME AND THROUGH ME\n-# AND WHEN IT HAS GONE PAST I WILL TURN THE INNER EYE TO SEE ITS PATH\n-# WHERE THE FEAR HAS GONE THERE WILL BE NOTHING\n-# ONLY I WILL REMAIN",
	"I have no words",
	"no comment",
	":raised_hand::expressionless::raised_back_of_hand:",
	"absolutely not",
	"YOOOOOO",
	"no clue",
	"and just like that, you’ve reached the end of my 200 responses — suggest more at https://pinniped.page/contact",
	"YES",
	"NO",
	"YUP",
	"# YES",
	"# NO",
	"maybe",
	"perhaps",
	"perchance",
	"¯\\_(ツ)_/¯",
	"0",
	"1",
	"2",
	"3",
	"4",
	"5",
	"6",
	"7",
	"8",
	"9",
	"10",
	"that’s nice but have you read https://ite.fyi/bot",
	"“happiness can happen in every channel”",
	"I love you",
	"0.5% chance of getting this response by the way",
	"HELPPP I NEED AN ADULT",
	"these responses are entirely random, trust me",
	"trust me, I know",
	"hmmmmm, you should listen to https://ite.fyi/playlist",
	"I wonder who last set the [wordlelele](https://pinniped.page/w)",
	"I cannot see the future",
	"the secret ingredient is crime",
	"LISAN AL-GAIB :pray:",
	"“I am the bus”",
	"“I JUSY GOTTA\nGRABD HEAPDONGS”",
	// images
	"https://media.tenor.com/vtQAn0rWsPkAAAAe/shocked-banana.png",
	"https://ite.fyi/assets/png/omega-seal/next-week-has-been-exhausting-cat.png",
	"https://ite.fyi/assets/png/omega-seal/celeste-grab-lunch.png",
	"https://ite.fyi/assets/png/omega-seal/microsoft-humour.png",
	"https://ite.fyi/assets/png/omega-seal/lying-today.png",
	"https://ite.fyi/assets/png/omega-seal/excitement-immeasurable.png",
	"https://ite.fyi/assets/png/omega-seal/typing-100.png",
	"https://ite.fyi/assets/png/omega-seal/cat-tongue.png",
	"https://ite.fyi/assets/png/omega-seal/log.png",
	"https://ite.fyi/assets/png/omega-seal/shop-too-heavy-seal.png",
	"https://ite.fyi/assets/png/omega-seal/yippee.png",
	"https://ite.fyi/assets/png/omega-seal/this-might-have-been-a-mistake.png",
	"https://ite.fyi/assets/png/omega-seal/monke.png",
	"https://ite.fyi/assets/png/omega-seal/piano-fly.png",
	"https://ite.fyi/assets/png/omega-seal/seal-of-approval.png",
	"https://ite.fyi/assets/png/omega-seal/invested.png",
	// GIFs
	"https://tenor.com/view/peak-peak-game-stare-roblox-funny-gif-14204149163935063245",
	"https://tenor.com/view/dog-funny-dog-dog-nose-big-nose-smelling-gif-8587307285099365553",
	"https://tenor.com/view/celeste-game-madeline-celeste-mountain-celeste-game-gif-5143604707485029548",
	"https://tenor.com/view/looker-peak-game-peak-aggrocrab-looking-gif-17841365269857828453",
	"https://tenor.com/view/bebe-gif-5526812072482676565",
	"https://tenor.com/view/severance-mark-s-gif-12484533603517447045",
	"https://tenor.com/view/is-this-supposed-to-be-here-bjorn-the-phoenician-scheme-is-this-necessary-do-we-need-this-gif-1905594004031913065",
	"https://tenor.com/view/dam-damn-gif-27530020",
	"https://tenor.com/view/horse-nodding-nodding-yes-horse-nodding-silly-gif-5152303604886252799",
	"https://tenor.com/view/galaxy-brain-meme-gif-25947987",
	"https://tenor.com/view/dono-wall-gif-24048347",
	"https://tenor.com/view/burned-food-wtf-gif-22978287",
	"https://tenor.com/view/rock-one-eyebrow-raised-rock-staring-the-rock-gif-22113367",
	"https://tenor.com/view/longestsoloever-lse-yapper-yapping-alert-gif-16222796328902842371",
	"https://tenor.com/view/shut-up-shush-shh-ok-bird-gif-17679708",
	"https://tenor.com/view/sure-john-cena-are-you-sure-gif-5783187",
	"https://tenor.com/view/yeah-bwoi-grin-chef-gif-18525191",
	"https://tenor.com/view/noice-nice-click-gif-8843762",
	"https://tenor.com/view/barney-no-himym-barney-smile-no-hm-no-barney-gif-26652793",
	"https://tenor.com/view/nope-scratch-that-reverse-it-willy-wonka-wonka-movie-wait-let%27s-do-that-again-timoth%C3%A9e-chalamet-gif-5727248394743768372",
	"https://tenor.com/view/hehehe-yup-hehehe-yup-vine-gif-24362208",
	"https://tenor.com/view/cat-bite-catbitcord-cat-cat-meme-cat-explosion-gif-17827142058596640794",
	"https://tenor.com/view/hiii-cat-wave-cat-wave-hi-gif-174708314057938083",
	"https://tenor.com/view/what-the-dog-doin-dogs-funny-gif-14571748077449260169",
	"https://tenor.com/view/no-correlation-gif-1271746605347850530",
	"https://tenor.com/view/samuel-arte-danse-dance-tronche-gif-2515245561940582384",
	"https://tenor.com/view/hampter-gif-20240312",
	"https://tenor.com/view/bellebows-tiktok-dog-funny-silly-gif-26293491",
	"https://giphy.com/gifs/crazy-ugo-ugolize-qkZ1TVtqlGfx1n9XKk",
	"https://giphy.com/gifs/G0gQWdeRxefSJgBalK",
	"https://giphy.com/gifs/gfejYZkgqE3OS7MU4r",
	"https://giphy.com/gifs/celebrate-agree-gay-larry-DzVLZDneVYzE7Ux2YR",
	"https://giphy.com/gifs/cool-giggle-non-chalant-TZ9VXG4Dm4AeBAHPK2",
	"https://giphy.com/gifs/disappointed-leave-quit-jx6ufu5mL8V9JgfLbb",
	"https://giphy.com/gifs/ywGp4PMJdeLyuRq7vJ",
	"https://klipy.com/gifs/seal-happy-4",
	"https://klipy.com/gifs/live-nuclear-reaction-live-tucker-reaction",
	"https://klipy.com/gifs/mishel",
	"https://klipy.com/gifs/happywithoutjt-deer",
	"https://klipy.com/gifs/usagi-belly-rub",
	"https://klipy.com/gifs/madeline-celeste-1",
	"https://klipy.com/gifs/joe-biden-what",
	"https://ite.fyi/assets/gif/omega-seal/itst-thanks.gif",
	"https://ite.fyi/assets/gif/omega-seal/actually-no.gif",
	"https://ite.fyi/assets/gif/omega-seal/he-fall.gif",
	"https://ite.fyi/assets/gif/omega-seal/itst-thanks.gif",
	"https://ite.fyi/assets/gif/omega-seal/le-bird-2.gif",
	"https://ite.fyi/assets/gif/omega-seal/roof-duck.gif",
	"https://ite.fyi/assets/gif/omega-seal/ta-energy.gif",
	"https://ite.fyi/assets/gif/omega-seal/uh-oh.gif",
	"https://ite.fyi/assets/gif/omega-seal/for-sure.gif",
	"https://ite.fyi/assets/gif/omega-seal/smile-dj.gif",
];
const specialResponses = [
	"let me cook",
	"on it",
	"sure, just a second",
	"whatever you say",
	"ok chief",
	"do I have to",
	"of everything you could have asked...why this",
	"what if I don’t want to",
	"bruh I just did",
	"sir yes sir right away sir",
	":expressionless:",
	"fine",
	"what happened that made you ask this",
	"AGAIN?",
	":white_check_mark:",
	"seriously? here?",
	"why now",
	"can’t — napping",
	"sigh",
	"sheesh alright",
];
let usage = {};
client.on("messageCreate", (message) => {
	try {
		if (message.author.bot) return;
		if (message.inGuild()) {
			if (!message.channel.permissionsFor(client.user).has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) return;
		}
		if (message.mentions.has(client.user)) {
			if (message.content == "<@960236750830194688> please refresh the guild member cache" && message.author.id == "390612175137406978") {
				response = specialResponses[Math.floor(Math.random() * specialResponses.length)];
				updateMembers();
			} else {
				response = mentionResponses[Math.floor(Math.random() * mentionResponses.length)];
			}
			if (message.author.id in usage) usage[message.author.id]++;
			else usage[message.author.id] = 1;
			message.reply(response);
			if (usage[message.author.id] % 10 == 0) message.reply(`📊 You have mentioned <@960236750830194688> **__${usage[message.author.id]} times__** since <t:${Math.round(startTime / 1000)}:R>. Just something to think about.`);
			conversationLogMessage(message, `${response} (#${usage[message.author.id]})`);
		}
	} catch (error) {
		conversationErrorMessage(message, error);
	}
});

// MONITOR CHANGES TO FORUM POST TAGS
client.on("threadUpdate", async (oldThread, newThread) => {
	try {
		sleep(1000);
		if (newThread.type == 11 && newThread.parent.type == 15 && allowedForumChannels.includes(newThread.parent.id)) {
			if (newThread.parent.availableTags.length > 0) {
				const oldTags = oldThread.appliedTags;
				const newTags = newThread.appliedTags;
				if (!(oldTags.length == newTags.length && oldTags.every((tag, i) => newTags[i] == tag))) {
					const removedTags = oldTags.filter((tag) => !newTags.includes(tag));
					const addedTags = newTags.filter((tag) => !oldTags.includes(tag));
					if (removedTags.length > 0 || addedTags.length > 0) {
						const fetchedAuditLogs = await newThread.guild.fetchAuditLogs({ limit: 1, type: AuditLogEvent.ThreadUpdate });
						const auditLogEntry = fetchedAuditLogs.entries.first();
						let executor = null;
						if (auditLogEntry && auditLogEntry.target?.id == newThread.id) {
							if (Date.now() - auditLogEntry.createdTimestamp < 3000) executor = auditLogEntry.executor;
						}
						if (!auditLogEntry.executor.bot) {
							for (let tag of removedTags) {
								const tagDetails = newThread.parent.availableTags.find((tagSource) => tagSource.id == tag);
								await newThread.send(
									`:label: ${executor ? `<@${executor.id}>` : "Someone"} **__REMOVED__** the ${tagDetails.emoji.name == null ? `<:${tagDetails.emoji.name}:${tagDetails.emoji.id}>` : tagDetails.emoji.name} \`${tagDetails.name}\` tag from this forum post.\n-# ${newThread.appliedTags.length}/5 tags, ${newThread.parent.availableTags.length} available`,
								);
								otherLogMessage(`noted addition of tag ${tag} to forum post ${newThread.id} by ${executor?.id}`);
							}
							for (let tag of addedTags) {
								const tagDetails = newThread.parent.availableTags.find((tagSource) => tagSource.id == tag);
								await newThread.send(
									`:label: ${executor ? `<@${executor.id}>` : "Someone"} **__ADDED__** the ${tagDetails.emoji.name == null ? `<:${tagDetails.emoji.name}:${tagDetails.emoji.id}>` : tagDetails.emoji.name} \`${tagDetails.name}\` tag to this forum post.\n-# ${newThread.appliedTags.length}/5 tags, ${newThread.parent.availableTags.length} available`,
								);
								otherLogMessage(`noted removal of tag ${tag} from forum post ${newThread.id} by ${executor?.id}`);
							}
						}
					}
				}
			}
		}
	} catch (error) {
		otherErrorMessage(error);
	}
});

// LISTEN TO 'omega-seal/status'
function statusListener() {
	onValue(botStatusRef, async (snapshot) => {
		const receivedData = snapshot.val();

		databaseLogMessage(false, "omega-seal/status", receivedData);

		// omega seal page ping
		if (receivedData == "offline" || receivedData == "populations") {
			let statusUpdate = {
				online: true,
				startTime: startTime,
			};

			try {
				await set(botStatusRef, statusUpdate);
				databaseLogMessage(true, "omega-seal/status", statusUpdate);
			} catch (error) {
				databaseErrorMessage(error);
			}
		}

		// update populations
		if (receivedData == "populations") {
			let populations = {};
			const guild = client.guilds.cache.get("755782483588677653");

			for (let i = 0; i < regions.length; i++) {
				const role = guild.roles.cache.find((role) => role.id === roles[i]);
				const population = role.members.size;
				populations[regions[i]] = population;
			}

			try {
				await set(ref(db, `omega-seal/the-square`), populations);
				databaseLogMessage(true, "omega-seal/the-square", populations);
			} catch (error) {
				databaseErrorMessage(error);
			}
		}
	});
}

// LISTEN TO 'omega-seal/contact-form-messages'
let messageIDs = []; // prevent sending alerts more than once
function contactFormMessagesListener() {
	onValue(botContactFormMessagesRef, async (snapshot) => {
		const receivedData = snapshot.val();

		databaseLogMessage(false, "omega-seal/contact-form-messages", receivedData);

		for (let messageID in receivedData) {
			if (!messageIDs.includes(messageID)) messageIDs.push(messageID);
			else continue;

			if (
				Object.keys(receivedData[messageID]).length != 5 ||
				!Object.keys(receivedData[messageID]).includes("typeSelected") ||
				!Object.keys(receivedData[messageID]).includes("prioritySelected") ||
				!Object.keys(receivedData[messageID]).includes("messageSubject") ||
				!Object.keys(receivedData[messageID]).includes("messageBody") ||
				!Object.keys(receivedData[messageID]).includes("timestamp")
			) {
				continue;
			}

			let type = receivedData[messageID].typeSelected.toString();
			let priority = receivedData[messageID].prioritySelected.toString();
			let subject = receivedData[messageID].messageSubject.toString().replaceAll(/`/g, "<backtick>");
			let body = receivedData[messageID].messageBody.toString().replaceAll(/```/g, "<backticks>");
			let timestamp = parseInt(receivedData[messageID].timestamp);

			if (!["ISSUES", "COMMENTS", "SUGGESTIONS", "QUESTIONS", "HELP", "OTHER"].includes(type)) continue;
			if (!["LOW", "MEDIUM", "HIGH"].includes(priority)) continue;

			if (subject.length > 100 || subject.length == 0) continue;
			if (body.length > 1500 || body.length == 0) continue;

			if (timestamp < 1750000000000 || timestamp > Date.now() + 86400000 || isNaN(timestamp)) continue;

			try {
				const response = await client.channels.cache
					.get("1395802045998567465")
					.send(
						`<@390612175137406978>\n## CONTACT FORM SUBMISSION RECEIVED\n-# \`${messageID}\` @ ${timestamp} = <t:${Math.round(
							timestamp / 1000,
						)}:R>\n**TYPE:** ${type}\n**PRIORITY:** ${priority}\n**SUBJECT:** \`${subject}\`\n\`\`\`md\n${body}\`\`\``,
					);
				response.react("☑️");
			} catch (error) {
				otherErrorMessage(error);
			}

			try {
				await set(ref(db, `omega-seal/contact-form-messages/${messageID}`), null);
				databaseLogMessage(true, `omega-seal/contact-form-messages/${messageID}`, null);
			} catch (error) {
				databaseErrorMessage(error);
			}
		}
	});
}

// LISTEN TO 'wordlelele/word'
let lastWordleleleTime = Date.now(); // the wordlelele message must not be sent more than every half hour
function wordleleleListener() {
	onValue(wordleleleWordRef, async (snapshot) => {
		const receivedData = snapshot.val();

		databaseLogMessage(false, "wordlelele/words", receivedData);

		if (/^[a-z]{1,20}$/.test(receivedData) && Date.now() - lastWordleleleTime >= 1800000) {
			lastWordleleleTime = Date.now();
			let n = "";
			if ([8, 11, 18].includes(receivedData.length)) n = "n";
			try {
				await client.channels.cache.get("1583977212795687025").send(`:bell: Someone set the [wordlelele](https://pinniped.page/w) <t:${Math.round(lastWordleleleTime / 1000)}:R> to a${n} ${receivedData.length}-letter word!`);
				otherLogMessage("sent wordlelele alert");
			} catch (error) {
				otherErrorMessage(error);
			}
		}
	});
}

// UTILITY: LATEX TO PNG
async function generateMathPNG(latex) {
	try {
		latex = `\\color{white} ${latex.replaceAll("\\\\", "\\\\ \\color{white} ")}`;
		const node = await mathJaxInstance.tex2svgPromise(latex, { display: true });
		const string = mathJaxInstance.startup.adaptor.innerHTML(node);
		if (string.includes("data-mjx-error")) throw new Error("invalid LaTeX syntax, please try again");
		return await sharp(Buffer.from(string), { density: 300 })
			.extend({
				top: 10,
				bottom: 10,
				left: 20,
				right: 20,
				background: { r: 0, g: 0, b: 0, alpha: 0 },
			})
			.png()
			.toBuffer();
	} catch (error) {
		otherErrorMessage(error);
		return null;
	}
}

// UTILITY: update guild member cache
function updateMembers() {
	client.guilds.cache.forEach(async (guild) => {
		try {
			await guild.members.fetch();
			otherLogMessage(`refreshed the guild member cache for server ${guild.id}`);
		} catch (error) {
			otherErrorMessage(error);
		}
	});
}
client.on("guildCreate", async () => {
	updateMembers();
});

// UTILITY: FORMAT DATE STRING FROM DATE OBJECT
function formatDate(date) {
	let year = date.getFullYear();
	let month = date.getMonth() + 1;
	let day = date.getDate();

	return `${year}/${month.toString().padStart(2, "0")}/${day.toString().padStart(2, "0")}`;
}

// UTILITY: FORMAT TIME FROM DATE (ADAPTED FROM THE GAME OF NUMBERS)
function formatTime(date) {
	let hour = date.getHours();
	let minute = date.getMinutes();
	let second = date.getSeconds();

	let half = "AM";
	if (hour >= 12) half = "PM";
	if (hour == 0) hour = 12;
	if (hour > 12) hour = hour % 12;

	return `${hour}:${minute.toString().padStart(2, "0")}:${second.toString().padStart(2, "0")} ${half}`;
}

// UTILITY: RANDOM HEX COLOUR CODE
function randomHex() {
	let characters = "0123456789abcdef";
	let string = "#";
	for (let i = 0; i < 6; i++) string += characters[Math.floor(Math.random() * characters.length)];
	return string;
}

// UTILITY: CONVERT HTML ENTITIES TO TEXT
function entitiesToText(string) {
	return string.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&ldquo;", "“").replaceAll("&rdquo;", "”").replaceAll("&lsquo;", "‘").replaceAll("&rsquo;", "’").replaceAll("&reg;", "®").replaceAll("&amp;", "&");
}

// UTILITY: WAIT (FROM THE GAME OF NUMBERS)
function sleep(duration) {
	return new Promise((resolve) => setTimeout(resolve, duration));
}

// UTILITY: LOG INTERACTION
async function logMessage(interaction, message) {
	let name = interaction.user.username;
	if (!interaction.inGuild()) name = `\x1b[33m[DM]\x1b[37m ${name}`;

	console.log(`\x1b[35m> /${interaction.commandName}\x1b[37m — ${message} | ${name} [${formatDate(new Date())} ${formatTime(new Date())}]`);
}

// UTILITY: LOG INTERACTION ERROR & SEND RESPONSE
async function errorMessage(interaction, error, deferred) {
	try {
		logMessage(interaction, "\x1b[31mERROR!!\x1b[37m");
		console.log(error);

		if (deferred) {
			await interaction.editReply(":bangbang: Deferred interaction experienced an error.");
			await interaction.followUp({
				content: `:fearful: Something went wrong....\n\`\`\`diff\n- ERROR!!\n- ${error}\n\`\`\`\n:bug: **Please report bugs!**\n> 1. check [the “DISCORD BOT” status entry](https://pinniped.page/status#DISCORD-BOT) and [GitHub](https://github.com/ObsidianSeal/Omega-Seal-The-Square/issues) to see if this is a known problem\n> 2. if the issue has yet to be reported, bring it up in [Seal Squad](https://ite.fyi/ss) or through [the contact page](https://pinniped.page/contact)\n > 3. be happy\n-# <@960236750830194688> v${VERSION}`,
				flags: [MessageFlags.Ephemeral, MessageFlags.SuppressEmbeds],
			});
		} else {
			await interaction.reply({
				content: `:fearful: Something went wrong....\n\`\`\`diff\n- ERROR!!\n- ${error}\n\`\`\`\n:bug: **Please report bugs!**\n> 1. check [the “DISCORD BOT” status entry](https://pinniped.page/status#DISCORD-BOT) and [GitHub](https://github.com/ObsidianSeal/Omega-Seal-The-Square/issues) to see if this is a known problem\n> 2. if the issue has yet to be reported, bring it up in [Seal Squad](https://ite.fyi/ss) or through [the contact page](https://pinniped.page/contact)\n > 3. be happy\n-# <@960236750830194688> v${VERSION}`,
				flags: [MessageFlags.Ephemeral, MessageFlags.SuppressEmbeds],
			});
		}
	} catch (error2) {
		console.log(error2);
	}
}

// UTILITY: LOG CONVERSATION
function conversationLogMessage(message, reply) {
	let name = message.author.username;
	if (!message.inGuild()) name = `\x1b[33m[DM]\x1b[37m ${name}`;

	console.log(`\x1b[35m${message.content}\x1b[37m >>> ${reply} | ${name} [${formatDate(new Date())} ${formatTime(new Date())}]`);
}

// UTILITY: LOG CONVERSATION ERROR
function conversationErrorMessage(message, error) {
	conversationLogMessage(message, "\x1b[31mERROR!!\x1b[37m");
	console.log(error);
}

// UTILITY: LOG DATABASE SEND/RECEIVE
async function databaseLogMessage(direction, path, content) {
	let colourText = "\x1b[34m[db] RECEIVE";
	if (direction) colourText = "\x1b[36m[db] SEND";

	console.log(`${colourText} @ ${path}\x1b[37m ${content} [${formatDate(new Date())} ${formatTime(new Date())}]`);
	console.log(content);
}

// UTILITY: LOG DATABASE ERROR
async function databaseErrorMessage(error) {
	console.log(`\x1b[31m[db] ERROR!!\x1b[37m [${formatDate(new Date())} ${formatTime(new Date())}]`);
	console.log(error);
}

// UTILITY: OTHER LOG
function otherLogMessage(message) {
	console.log(`${message} [${formatDate(new Date())} ${formatTime(new Date())}]`);
}

// UTILITY: OTHER ERROR
function otherErrorMessage(error) {
	console.log(`\x1b[31mERROR!!\x1b[37m [${formatDate(new Date())} ${formatTime(new Date())}]`);
	console.log(error);
}

/*
 * colours (for the VSCode theme I use)
 * ----------------------------------------
 * RED = \x1b[31m (errors)
 * ORANGE = \x1b[34m (database receive)
 * YELLOW = \x1b[33m (special)
 * GREEN = \x1b[32m (successes)
 * BLUE = \x1b[36m (database send)
 * PURPLE = \x1b[35m (logging)
 * reset = \x1b[37m
 */

console.log("\x1b[31m.\x1b[34m.\x1b[33m.\x1b[32m.\x1b[36m.\x1b[35m.\x1b[37m\n");
