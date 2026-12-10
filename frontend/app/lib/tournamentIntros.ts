// Présentations éditoriales des grands tournois, écrites par la rédaction.
// Clé : `<wiki>:<id>` (l'id n'est unique que dans son wiki). Un tournoi sans entrée garde sa page telle quelle.
// `summary` : description Google / réseaux (160 caractères max, testé), `paragraphs` : texte affiché sur la page.
export interface TournamentIntro {
  summary: string;
  paragraphs: string[];
}

export const INTROS: Record<string, TournamentIntro> = {
  'counterstrike:345115': {
    summary:
      'PGL Major Singapore 2026 : 32 équipes, 1,25 million de dollars, du 24 novembre au 13 décembre. Format, calendrier et résultats du 2e Major CS2 de la saison.',
    paragraphs: [
      "Le PGL Major Singapore 2026 est le deuxième Major de Counter-Strike 2 de la saison, et le premier jamais organisé en Asie du Sud-Est. Du 24 novembre au 13 décembre, 32 équipes se disputent 1,25 million de dollars, dont 500 000 pour le vainqueur.",
      "Trois phases suisses de 16 équipes, du 24 novembre au 6 décembre, réduisent le plateau à huit qualifiées. Seize équipes démarrent au Stage 1, huit invitées rejoignent la compétition au Stage 2, huit autres au Stage 3. Les deux premiers stages mêlent Bo1 et Bo3, le Stage 3 se joue uniquement en Bo3.",
      "Les huit survivantes se retrouvent au Singapore Indoor Stadium du 10 au 13 décembre pour une phase finale à élimination directe : quarts et demi-finales en Bo3, grande finale en Bo5. Le Major est diffusé sur les chaînes officielles de PGL, dont Twitch.",
    ],
  },
  'overwatch:136266': {
    summary:
      "OWCS World Finals 2026 : 12 équipes à Guangzhou du 2 au 6 décembre, en double élimination. Calendrier, résultats et bracket de la finale mondiale d'Overwatch.",
    paragraphs: [
      "Les OWCS World Finals referment la saison 2026 de l'Overwatch Champions Series, le circuit lancé en 2024 pour succéder à l'Overwatch League. Douze équipes, issues de quatre régions, se retrouvent à Guangzhou, en Chine, du 2 au 6 décembre : c'est la première fois que la finale mondiale quitte Stockholm.",
      "Le tournoi se joue en double élimination, avec un tour d'avance pour la tête de série de chaque région. Les deux premiers jours se déroulent en studio, puis la compétition passe au Guangzhou Gymnasium du 4 au 6 décembre, jour de la grande finale. Twisted Minds, vainqueur en 2025, remet son titre en jeu.",
    ],
  },
  'easportsfc:15981': {
    summary:
      'FC Pro 27 Open : 533 000 $ en jeu, phases de groupes du 30 novembre au 18 janvier, finale le 25 janvier 2027. Calendrier, résultats et classements EA SPORTS FC.',
    paragraphs: [
      "Le FC Pro 27 Open est l'un des temps forts de la saison FC Pro d'EA SPORTS FC 27 : 533 000 dollars de prize money, sur 2,5 millions répartis sur l'ensemble de la saison.",
      "Les phases de groupes, en double round-robin, se jouent du 30 novembre 2026 au 18 janvier 2027, avant une finale le 25 janvier 2027. L'épreuve s'inscrit dans le parcours qui mène au FC Pro World Championship, doté d'un million de dollars.",
    ],
  },
  'easportsfc:15655': {
    summary:
      "UEFA eEURO 2026 : 8 finalistes, finale le 12 décembre aux BBC Studios de Londres. Format, résultats et enjeux du tournoi EA SPORTS FC des sélections nationales.",
    paragraphs: [
      "L'UEFA eEURO 2026 réunit les meilleurs joueurs d'EA SPORTS FC sous les couleurs de leur sélection nationale. Après la sélection des joueurs fin août et une phase de groupes en ligne les 17 et 18 octobre, huit finalistes se sont qualifiés.",
      "La finale a lieu le 12 décembre aux BBC Studios, à Londres, en une journée et en élimination directe. Le vainqueur décroche une place dans les Play-Ins du FC Pro World Championship. Le Danois Anders Vejrgang, vainqueur des deux premières éditions, remet son titre en jeu.",
    ],
  },
  'dota2:194405': {
    summary:
      'DreamLeague Season 30 : 24 équipes, 750 000 $, du 2 au 13 décembre. Groupe suisse en Bo3, puis playoffs en double élimination. Résultats et bracket Dota 2.',
    paragraphs: [
      "DreamLeague Season 30 est le dernier tournoi Tier 1 de Dota 2 de l'année 2026. Vingt-quatre équipes, contre seize à l'édition précédente, s'affrontent en ligne du 2 au 13 décembre pour 750 000 dollars, en recul par rapport au million habituel, et 21 100 points ESL Pro Tour.",
      "La phase de groupes, en système suisse sur six rondes, se joue du 2 au 7 décembre, toutes les séries en Bo3. Les huit meilleures équipes passent en playoffs, en double élimination, du 8 au 13 décembre : Bo3 partout, sauf la grande finale en Bo5.",
    ],
  },
  'callofduty:29174': {
    summary:
      'Call of Duty League 2027 Kickoff Classic : 16 équipes, 20 000 $, du 4 au 13 décembre en ligne. Format, calendrier et résultats du lancement de la saison CDL.',
    paragraphs: [
      "Le Kickoff Classic ouvre la saison 2027 de la Call of Duty League. Ce tournoi en ligne se joue du 4 au 13 décembre 2026, avec 20 000 $ de dotation. La saison se joue sur Call of Duty: Modern Warfare 4. Il réunit les 12 équipes de la CDL et quatre équipes Challengers, soit 16 formations. Les quatre Challengers sont les deux meilleures équipes nord-américaines de chacune des Challengers Cup #1 et #2.",
      "Le seeding n'a pas été fixé par la ligue : les équipes de la CDL se sont classées entre elles. La première semaine se joue en phase de groupes, et les huit meilleures équipes passent en semaine 2, un tableau à double élimination. Les groupes vont de A à D, et le tableau final comporte un upper bracket et un lower bracket.",
      "Les matchs sont diffusés sur la chaîne YouTube officielle de la Call of Duty League.",
    ],
  },
  'rocketleague:174529': {
    summary:
      'RLCS Club Championship 2027 Kick-Off : 24 équipes, 300 000 $, Londres, 9-13 décembre. Format, calendrier et résultats du lancement de la saison Rocket League.',
    paragraphs: [
      "Le RLCS Club Championship 2027 Kick-Off lance la nouvelle saison de Rocket League. Organisé par Epic Games et BLAST au Copper Box Arena de Londres, du 9 au 13 décembre, il met en jeu 300 000 dollars et ouvre le Club Championship, le nouveau circuit par clubs annoncé en septembre par Psyonix et BLAST, doté de 2,5 millions de dollars sur la saison.",
      "Le plateau passe de huit à 24 équipes. Vingt clubs invités du programme partenaire, dont Karmine Corp et Team Vitality, y retrouvent quatre qualifiés issus des Opens régionaux : Geekay Esports pour l'Europe, M80 pour l'Amérique du Nord, Team Vision pour le Moyen-Orient et l'Afrique du Nord, PCS Stride pour l'Amérique du Sud.",
      "Le tournoi se joue en 3v3 et en double élimination. Les huit meilleures têtes de série entrent directement au deuxième tour du bracket supérieur, les seize autres démarrent au premier tour, et la grande finale se joue sans reset de bracket. Les deux premiers jours se déroulent à huis clos, le public est admis du 11 au 13 décembre. Les matchs sont diffusés sur la chaîne Twitch officielle de Rocket League.",
      "Après Londres, les clubs enchaînent avec des ligues régionales en ligne, qui qualifient pour la Club Finale, une LAN à 16 équipes en 2027.",
    ],
  },
  'valorant:91787': {
    summary:
      'Project Blender 2026 Phase 3 : 8 équipes, élimination directe en BO3, 90 000 € de dotation, du 18 au 20 décembre 2026. Programme et équipes.',
    paragraphs: [
      "Phase 3 est la finale de Project Blender 2026, compétition Valorant EMEA organisée par Riot Games et GOZULTING dans le cadre des Partner Series. Elle se joue du 18 au 20 décembre 2026, en élimination directe avec des matchs en BO3, pour 90 000 € de dotation. Les picks et bans passent par le système Blender Draft.",
      "Huit équipes sont au rendez-vous : six invitées (BBL Esports, FUT Esports, Team Liquid, Aurora Gaming, Mandatory et Gentle Mates) et deux qualifiées via la Phase 2 (CGN Esports et Eintracht Frankfurt). Les quarts de finale ouvrent la compétition le vendredi 18 décembre, les demi-finales et la finale suivent le week-end.",
      "La compétition a démarré par un qualificatif ouvert les 3 et 4 octobre, suivi de la Phase 2 du 21 au 24 octobre. Les Phases 2 et 3 sont diffusées sur la chaîne Twitch officielle de Valorant France (@valorant_fr) et sur la chaîne YouTube de Project Blender.",
    ],
  },
};

export function getTournamentIntroEntry(wiki: string | null | undefined, id: number | string | null | undefined): TournamentIntro | null {
  if (!wiki || id === null || id === undefined) return null;
  return INTROS[`${wiki}:${id}`] ?? null;
}

export function getTournamentIntro(wiki: string | null | undefined, id: number | string | null | undefined): string[] | null {
  return getTournamentIntroEntry(wiki, id)?.paragraphs ?? null;
}
