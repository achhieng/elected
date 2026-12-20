// Name pools by heritage, so a generated character's name fits their family background.
// Pools are common given names and surnames for each community; any resemblance of a generated
// combination to a real person is coincidental.

export interface NamePool {
  f: string[];
  m: string[];
  last: string[];
  /** chance a second-generation Australian has an English given name instead */
  anglo?: number;
  /** how often this heritage appears among generated characters */
  weight: number;
  overseas?: string[];
  languages?: string[];
}

const A_F = [
  'Olivia', 'Charlotte', 'Amelia', 'Isla', 'Mia', 'Grace', 'Sophie', 'Chloe', 'Emily', 'Ruby', 'Zoe', 'Hannah', 'Jessica', 'Sarah', 'Rebecca', 'Kate', 'Lucy', 'Megan',
  'Bronwyn', 'Kylie', 'Leanne', 'Natalie', 'Tegan', 'Annabel', 'Harriet', 'Georgia', 'Madeleine', 'Penny', 'Fiona', 'Deborah', 'Margaret', 'Helen', 'Tahlia', 'Brooke',
  'Courtney', 'Danielle', 'Tamsin', 'Imogen', 'Freya', 'Ivy', 'Matilda', 'Pippa', 'Clare', 'Alison', 'Belinda', 'Catherine', 'Joanne', 'Karen', 'Louise', 'Michelle',
  'Nicole', 'Rachel', 'Samantha', 'Tanya', 'Vanessa', 'Wendy', 'Amanda', 'Jodie', 'Kristy', 'Melissa', 'Lisa', 'Jane', 'Susan', 'Julie', 'Anne', 'Elizabeth', 'Lauren',
  'Ellie', 'Abigail', 'Jacqueline', 'Kirsten', 'Rosemary', 'Gillian', 'Heather', 'Sally', 'Victoria', 'Caitlin', 'Jasmine', 'Holly', 'Erin', 'Bianca', 'Stephanie',
];
const A_M = [
  'Jack', 'Oliver', 'William', 'Noah', 'Thomas', 'James', 'Lachlan', 'Henry', 'Liam', 'Ethan', 'Cooper', 'Riley', 'Harrison', 'Angus', 'Hamish', 'Callum', 'Fletcher',
  'Darren', 'Craig', 'Shane', 'Wayne', 'Brett', 'Scott', 'Glenn', 'Trent', 'Mitchell', 'Bradley', 'Rhys', 'Dominic', 'Patrick', 'Michael', 'Andrew', 'Peter', 'Malcolm',
  'Jarrod', 'Corey', 'Kieran', 'Tobias', 'Felix', 'Rupert', 'Alistair', 'Hugh', 'Edward', 'Sam', 'Ben', 'Joel', 'Nathan', 'Luke', 'Matthew', 'Tim', 'Daniel', 'David',
  'Mark', 'Paul', 'Stephen', 'Anthony', 'Christopher', 'Gregory', 'Robert', 'Richard', 'Simon', 'Stuart', 'Troy', 'Adam', 'Jason', 'Justin', 'Rohan', 'Josh', 'Dylan',
  'Jake', 'Tom', 'Nick', 'Jonathon', 'Gavin', 'Kevin', 'Ross', 'Neil', 'Graham', 'Geoff', 'Barry', 'Ian', 'Kim', 'Dean', 'Brendan', 'Aaron', 'Blake', 'Toby',
];
const A_LAST = [
  'Smith', 'Jones', 'Williams', 'Brown', 'Wilson', 'Taylor', 'Johnson', 'White', 'Martin', 'Anderson', 'Thompson', 'Thomas', 'Walker', 'Harris', 'Robinson', 'King',
  'Davis', 'Wright', 'Evans', 'Roberts', 'Green', 'Hall', 'Wood', 'Jackson', 'Clarke', 'Lewis', 'James', 'Phillips', 'Mitchell', 'Turner', 'Baker', 'Cooper', 'Hill',
  'Ward', 'Morris', 'Young', 'Edwards', 'Hughes', 'Parker', 'Bennett', 'Cook', 'Carter', 'Price', 'Watson', 'Bailey', 'Hunt', 'Barnes', 'Webb', 'Lawson', 'Ellis',
  'Ashworth', 'Pemberton', 'Whitlock', 'Kingsley', 'Lockhart', 'Hollis', 'Wakefield', 'Crossley', 'Fairweather', 'Ingram', 'Marsh', 'Northcott', 'Pascoe', 'Radford',
  'Selwyn', 'Dunstan', 'Everingham', 'Forsyth', 'Hargreaves', 'Leggett', 'Chapman', 'Fletcher', 'Gardner', 'Holmes', 'Lambert', 'Mason', 'Newman', 'Osborne', 'Palmer',
  'Rowe', 'Sharp', 'Spencer', 'Stevens', 'Sutton', 'Tucker', 'Walsh', 'Weston', 'Whitfield', 'Hutchinson', 'Pearce', 'Simmons', 'Dawson', 'Bishop', 'Hayward',
];

export const HERITAGE_NAMES: Record<string, NamePool> = {
  'Anglo-Australian': { f: A_F, m: A_M, last: A_LAST, weight: 15 },
  'English': { f: [...A_F.slice(0, 40), 'Poppy', 'Florence', 'Rosie', 'Eleanor'], m: [...A_M.slice(0, 40), 'Alfie', 'Archie', 'Rory', 'Jonty'], last: [...A_LAST.slice(0, 60), 'Atkinson', 'Briggs', 'Fowler', 'Pickering', 'Wainwright'], weight: 2.5, overseas: ['London', 'Manchester', 'Birmingham', 'Leeds', 'Bristol'] },
  'Irish-Australian': {
    f: ['Siobhan', 'Niamh', 'Aoife', 'Ciara', 'Orla', 'Maeve', 'Bridget', 'Kathleen', 'Mary', 'Erin', 'Sinead', 'Roisin', 'Clodagh', 'Fiona', 'Deirdre', 'Grainne', 'Eileen', 'Kate', 'Molly', 'Nora'],
    m: ['Sean', 'Liam', 'Ciaran', 'Declan', 'Brendan', 'Patrick', 'Eamon', 'Cormac', 'Kieran', 'Conor', 'Padraig', 'Fergus', 'Niall', 'Kevin', 'Brian', 'Dermot', 'Rory', 'Darragh', 'Michael', 'Shane'],
    last: ["O'Brien", "O'Connor", 'Murphy', 'Kelly', 'Ryan', 'Gallagher', 'Doyle', 'Byrne', 'Fitzgerald', 'Sullivan', 'Quinlan', "O'Neill", 'Walsh', 'McCarthy', 'Brennan', 'Kennedy', 'Lynch', 'Dwyer', 'Keane', 'Flanagan', 'Callaghan', 'Hogan', 'Moloney', 'Delaney', 'Costello', 'Keneally', 'Hennessy', "O'Dea", 'Farrell', 'Nolan'],
    anglo: 0.55, weight: 4, overseas: ['Dublin', 'Cork', 'Galway', 'Limerick', 'Belfast'],
  },
  'Scottish-Australian': {
    f: ['Isla', 'Morag', 'Kirsty', 'Fiona', 'Ailsa', 'Catriona', 'Eilidh', 'Mhairi', 'Iona', 'Shona', 'Elspeth', 'Heather', 'Jean', 'Flora'],
    m: ['Angus', 'Hamish', 'Callum', 'Ewan', 'Alasdair', 'Fraser', 'Duncan', 'Gregor', 'Ross', 'Murray', 'Iain', 'Euan', 'Lachlan', 'Malcolm', 'Douglas', 'Graeme'],
    last: ['McDonald', 'Campbell', 'Stewart', 'Fraser', 'Morrison', 'Henderson', 'MacLeod', 'Robertson', 'Reid', 'Ross', 'Murray', 'Paterson', 'Cameron', 'Sinclair', 'Gilmour', 'Grieve', 'Mackenzie', 'Buchanan', 'Ferguson', 'McIntyre', 'Munro', 'Gordon', 'Douglas', 'Mackay', 'Drummond', 'Kerr'],
    anglo: 0.55, weight: 3, overseas: ['Glasgow', 'Edinburgh', 'Aberdeen', 'Dundee'],
  },
  Welsh: { f: ['Carys', 'Cerys', 'Bethan', 'Ffion', 'Seren', 'Megan', 'Rhiannon', 'Sian', 'Nia', 'Gwen'], m: ['Rhys', 'Owain', 'Dafydd', 'Gareth', 'Huw', 'Iwan', 'Gethin', 'Emyr', 'Dylan', 'Aled'], last: ['Jones', 'Davies', 'Evans', 'Griffiths', 'Lloyd', 'Morgan', 'Powell', 'Pritchard', 'Rees', 'Vaughan', 'Llewellyn', 'Bowen', 'Howells', 'Price'], anglo: 0.6, weight: 1, overseas: ['Cardiff', 'Swansea'] },
  Aboriginal: { f: A_F, m: A_M, last: ['Mundine', 'Briggs', 'Wright', 'Kennedy', 'Coe', 'Thorpe', 'Peris', 'Walker', 'Roberts', 'Simpson', 'Morgan', 'Bell', 'Hunter', 'Carter', 'Murray', 'Graham', 'Lovett', 'Stewart', 'Hill', 'Williams', 'Collins', 'Dodson', 'Ross', 'Davey', 'Stokes', 'Atkinson', 'Saunders', 'Ah Kit', 'Pearson', 'Clarke'], weight: 1.4 },
  'Torres Strait Islander': { f: [...A_F.slice(0, 30), 'Merindah', 'Ina', 'Lizzie'], m: [...A_M.slice(0, 30), 'Getano', 'Aaron', 'Mosby'], last: ['Mabo', 'Bani', 'Mosby', 'Nona', 'Lui', 'Stephen', 'Ahmat', 'Gela', 'Pearson', 'Tapim', 'Waia', 'Billy', 'Elu', 'Kris', 'Akiba'], weight: 0.5 },
  Italian: {
    f: ['Giulia', 'Francesca', 'Chiara', 'Alessandra', 'Sofia', 'Valentina', 'Elena', 'Lucia', 'Maria', 'Rosa', 'Teresa', 'Carmela', 'Antonella', 'Gabriella', 'Silvana', 'Daniela', 'Paola', 'Federica', 'Marisa', 'Angela'],
    m: ['Marco', 'Luca', 'Giuseppe', 'Antonio', 'Francesco', 'Alessandro', 'Matteo', 'Lorenzo', 'Salvatore', 'Vincenzo', 'Domenico', 'Roberto', 'Paolo', 'Stefano', 'Carlo', 'Nicola', 'Pietro', 'Fabio', 'Massimo', 'Enzo'],
    last: ['Rossi', 'Romano', 'Ferraro', 'Esposito', 'Conti', 'Russo', 'Bianchi', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Costa', 'Fontana', 'Moretti', 'Barbieri', 'Lombardi', 'Mancini', 'Rizzo', 'Caruso', 'De Luca', 'Santoro', 'Marchetti', 'Ferrari', 'Colombo', 'Mazza', 'Vitale', 'Pellegrino', 'Di Natale', 'Panetta', 'Zappia', 'Iannello', 'Tripodi', 'Mirabella'],
    anglo: 0.35, weight: 2.4, overseas: ['Milan', 'Rome', 'Naples', 'Palermo', 'Reggio Calabria'], languages: ['Italian (conversational)'],
  },
  Greek: {
    f: ['Eleni', 'Despina', 'Maria', 'Georgia', 'Sophia', 'Katerina', 'Anastasia', 'Vasiliki', 'Christina', 'Dimitra', 'Ioanna', 'Konstantina', 'Panagiota', 'Athena', 'Theodora', 'Stella', 'Voula', 'Effie'],
    m: ['Nikos', 'Giorgos', 'Dimitrios', 'Konstantinos', 'Ioannis', 'Christos', 'Vasilis', 'Spiros', 'Theo', 'Kostas', 'Panagiotis', 'Andreas', 'Stavros', 'Michalis', 'Petros', 'Alexandros', 'Steve', 'Con'],
    last: ['Papadopoulos', 'Nikolaidis', 'Georgiou', 'Konstantinou', 'Dimitriou', 'Papadakis', 'Vlahos', 'Kyriakou', 'Christodoulou', 'Andreou', 'Pappas', 'Karagiannis', 'Mitsotakis', 'Stavrou', 'Theodorou', 'Ioannou', 'Antoniou', 'Pavlou', 'Economou', 'Kalogerakis', 'Tsoukalas', 'Xenophon', 'Zografos'],
    anglo: 0.3, weight: 2, overseas: ['Athens', 'Thessaloniki', 'Nicosia'], languages: ['Greek (fluent)'],
  },
  Maltese: { f: ['Marija', 'Rita', 'Doris', 'Carmen', 'Josephine', 'Graziella', 'Rosanne', 'Antonella'], m: ['Joseph', 'Charles', 'Mario', 'Emanuel', 'Carmel', 'Anthony', 'Paul', 'Raymond'], last: ['Borg', 'Camilleri', 'Vella', 'Farrugia', 'Zammit', 'Galea', 'Micallef', 'Grech', 'Attard', 'Spiteri', 'Azzopardi', 'Cassar', 'Mifsud', 'Debono', 'Schembri', 'Pace'], anglo: 0.5, weight: 0.8, overseas: ['Valletta'] },
  Spanish: { f: ['Lucía', 'Carmen', 'Isabel', 'Elena', 'Marta', 'Paula', 'Pilar', 'Rocío', 'Alba', 'Inés'], m: ['Javier', 'Carlos', 'Pablo', 'Alejandro', 'Diego', 'Sergio', 'Miguel', 'Raúl', 'Andrés', 'Álvaro'], last: ['García', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Romero', 'Navarro', 'Torres', 'Ruiz', 'Moreno', 'Jiménez', 'Ortega', 'Delgado', 'Castillo'], anglo: 0.3, weight: 0.6, overseas: ['Madrid', 'Barcelona', 'Santiago', 'Buenos Aires'], languages: ['Spanish (fluent)'] },
  Portuguese: { f: ['Ana', 'Beatriz', 'Inês', 'Mariana', 'Joana', 'Rita', 'Catarina'], m: ['João', 'Tiago', 'Rui', 'Nuno', 'Miguel', 'Duarte', 'Pedro'], last: ['Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Sousa', 'Gonçalves', 'Almeida', 'Carvalho'], anglo: 0.3, weight: 0.4, overseas: ['Lisbon', 'Porto', 'São Paulo'] },
  French: { f: ['Camille', 'Margaux', 'Chloé', 'Juliette', 'Amélie', 'Claire', 'Élodie', 'Sophie', 'Manon', 'Céline'], m: ['Antoine', 'Julien', 'Nicolas', 'Mathieu', 'Olivier', 'Pierre', 'Guillaume', 'Laurent', 'Thibault', 'Rémi'], last: ['Dubois', 'Laurent', 'Moreau', 'Lefebvre', 'Girard', 'Bonnet', 'Fontaine', 'Rousseau', 'Mercier', 'Blanchard', 'Chevalier', 'Gauthier', 'Marchand', 'Dufresne'], anglo: 0.35, weight: 0.5, overseas: ['Paris', 'Lyon', 'Nouméa'], languages: ['French (fluent)'] },
  German: { f: ['Anna', 'Katrin', 'Lena', 'Sabine', 'Heike', 'Johanna', 'Greta', 'Ingrid', 'Annika', 'Lisa'], m: ['Lukas', 'Jonas', 'Stefan', 'Matthias', 'Klaus', 'Florian', 'Tobias', 'Felix', 'Dieter', 'Max'], last: ['Schmidt', 'Müller', 'Becker', 'Fischer', 'Wagner', 'Weber', 'Hoffmann', 'Schulz', 'Koch', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Krause', 'Hartmann', 'Lange', 'Zimmermann', 'Braun', 'Krüger'], anglo: 0.5, weight: 1.2, overseas: ['Berlin', 'Hamburg', 'Munich', 'Vienna', 'Zurich'] },
  Dutch: { f: ['Anouk', 'Sanne', 'Femke', 'Ilse', 'Marieke', 'Lotte', 'Annelies', 'Joke'], m: ['Jan', 'Pieter', 'Joost', 'Bram', 'Daan', 'Wouter', 'Hendrik', 'Maarten'], last: ['de Jong', 'Vos', 'van Dijk', 'Bakker', 'Visser', 'Smit', 'de Vries', 'Meijer', 'Mulder', 'de Boer', 'Jansen', 'van der Berg', 'Dekker', 'Verhoeven', 'Brouwer', 'Hendriks'], anglo: 0.55, weight: 1, overseas: ['Amsterdam', 'Rotterdam', 'Utrecht'] },
  Norwegian: { f: ['Ingrid', 'Kari', 'Silje', 'Ida', 'Marte', 'Hanne', 'Tonje', 'Ragnhild', 'Synnøve', 'Line', 'Anne', 'Hilde', 'Marit', 'Solveig', 'Guro', 'Kristin'], m: ['Ole', 'Lars', 'Erlend', 'Jon', 'Knut', 'Håkon', 'Sindre', 'Bjørnar', 'Torbjørn', 'Eirik', 'Per', 'Magnus', 'Sverre', 'Trond', 'Geir', 'Øystein'], last: ['Hansen', 'Johansen', 'Olsen', 'Larsen', 'Andersen', 'Pedersen', 'Nilsen', 'Kristiansen', 'Jensen', 'Karlsen', 'Haugen', 'Bakken', 'Solberg', 'Moen', 'Lie', 'Strand', 'Berg', 'Dahl', 'Halvorsen', 'Aas', 'Hagen', 'Lunde', 'Sæther', 'Myhre'], anglo: 0, weight: 0, overseas: ['Bergen', 'Trondheim', 'Stavanger'] },
  Swedish: { f: ['Anna', 'Maria', 'Karin', 'Lena', 'Elin', 'Sara', 'Emma', 'Johanna', 'Ulrika', 'Malin', 'Linnea', 'Ebba', 'Helena', 'Ida', 'Sofia', 'Åsa'], m: ['Erik', 'Lars', 'Anders', 'Johan', 'Per', 'Magnus', 'Mikael', 'Fredrik', 'Niklas', 'Mattias', 'Henrik', 'Jonas', 'Oskar', 'Gustaf', 'Daniel', 'Björn'], last: ['Andersson', 'Johansson', 'Karlsson', 'Nilsson', 'Eriksson', 'Larsson', 'Olsson', 'Persson', 'Svensson', 'Gustafsson', 'Pettersson', 'Jonsson', 'Lindberg', 'Lindqvist', 'Bergström', 'Holm', 'Sandberg', 'Forsberg', 'Lundgren', 'Engström', 'Wallin', 'Sjöberg', 'Nyström', 'Hedlund'], anglo: 0, weight: 0, overseas: ['Gothenburg', 'Malmö', 'Uppsala'] },
  Danish: { f: ['Mette', 'Anne', 'Kirsten', 'Hanne', 'Lene', 'Pia', 'Camilla', 'Louise', 'Sofie', 'Ida', 'Signe', 'Trine', 'Marianne', 'Karina', 'Stine', 'Rikke'], m: ['Søren', 'Jens', 'Lars', 'Henrik', 'Mads', 'Rasmus', 'Mikkel', 'Anders', 'Peter', 'Morten', 'Jesper', 'Thomas', 'Kasper', 'Christian', 'Martin', 'Troels'], last: ['Nielsen', 'Jensen', 'Hansen', 'Pedersen', 'Andersen', 'Christensen', 'Larsen', 'Sørensen', 'Rasmussen', 'Jørgensen', 'Petersen', 'Madsen', 'Kristensen', 'Olsen', 'Thomsen', 'Poulsen', 'Johansen', 'Mortensen', 'Knudsen', 'Mikkelsen', 'Lund', 'Dahl', 'Frederiksen', 'Holm'], anglo: 0, weight: 0, overseas: ['Aarhus', 'Odense', 'Aalborg'] },
  Somali: { f: ['Amina', 'Hodan', 'Faduma', 'Sahra', 'Ifrah', 'Hibo'], m: ['Abdi', 'Mohamed', 'Ahmed', 'Hassan', 'Yusuf', 'Omar'], last: ['Ali', 'Hassan', 'Abdi', 'Farah', 'Warsame', 'Osman', 'Mohamud', 'Aden'], anglo: 0, weight: 0, overseas: ['Mogadishu', 'Hargeisa'] },
  Pakistani: { f: ['Ayesha', 'Fatima', 'Sana', 'Nadia', 'Hina', 'Rabia'], m: ['Imran', 'Ali', 'Kamran', 'Usman', 'Zeeshan', 'Hamza'], last: ['Khan', 'Malik', 'Butt', 'Chaudhry', 'Raja', 'Hussain', 'Qureshi', 'Iqbal'], anglo: 0, weight: 0, overseas: ['Lahore', 'Karachi', 'Islamabad'] },
  Scandinavian: { f: ['Ingrid', 'Astrid', 'Sigrid', 'Freja', 'Linnea', 'Maja', 'Elin', 'Karin', 'Signe', 'Tove'], m: ['Erik', 'Lars', 'Anders', 'Magnus', 'Nils', 'Henrik', 'Mikkel', 'Soren', 'Bjorn', 'Olaf'], last: ['Larsen', 'Hansen', 'Nielsen', 'Andersen', 'Johansson', 'Lindqvist', 'Eriksson', 'Pedersen', 'Olsen', 'Berg', 'Lindgren', 'Haugen', 'Nyström', 'Sorensen'], anglo: 0.5, weight: 0.6, overseas: ['Copenhagen', 'Stockholm', 'Oslo', 'Helsinki'] },
  Polish: { f: ['Agnieszka', 'Katarzyna', 'Magdalena', 'Joanna', 'Ewa', 'Zofia', 'Anna', 'Marta', 'Aleksandra', 'Dorota'], m: ['Piotr', 'Tomasz', 'Krzysztof', 'Pawel', 'Marek', 'Jakub', 'Wojciech', 'Andrzej', 'Michal', 'Lukasz'], last: ['Kowalski', 'Nowak', 'Wiśniewski', 'Wójcik', 'Kowalczyk', 'Kamiński', 'Lewandowski', 'Zieliński', 'Szymański', 'Dąbrowski', 'Kozłowski', 'Jankowski', 'Mazur', 'Krawczyk'], anglo: 0.5, weight: 0.8, overseas: ['Warsaw', 'Kraków', 'Gdańsk'] },
  Czech: { f: ['Tereza', 'Lucie', 'Petra', 'Jana', 'Klára', 'Veronika'], m: ['Jiří', 'Tomáš', 'Ondřej', 'Martin', 'Pavel', 'Jakub'], last: ['Novák', 'Svoboda', 'Dvořák', 'Černý', 'Procházka', 'Kučera', 'Veselý', 'Horák', 'Němec', 'Marek'], anglo: 0.5, weight: 0.3, overseas: ['Prague', 'Brno', 'Bratislava'] },
  Hungarian: { f: ['Zsófia', 'Eszter', 'Katalin', 'Réka', 'Anna', 'Dóra', 'Ildikó'], m: ['László', 'Gábor', 'Zoltán', 'Balázs', 'Péter', 'András', 'Attila'], last: ['Nagy', 'Kovács', 'Tóth', 'Szabó', 'Horváth', 'Varga', 'Kiss', 'Molnár', 'Németh', 'Farkas', 'Balogh', 'Takács'], anglo: 0.55, weight: 0.4, overseas: ['Budapest', 'Debrecen'] },
  Ukrainian: { f: ['Oksana', 'Olena', 'Iryna', 'Natalia', 'Yulia', 'Tetiana', 'Kateryna', 'Halyna'], m: ['Oleksandr', 'Andriy', 'Taras', 'Mykola', 'Bohdan', 'Dmytro', 'Yaroslav', 'Volodymyr'], last: ['Shevchenko', 'Kovalenko', 'Bondarenko', 'Tkachenko', 'Kravchenko', 'Melnyk', 'Boyko', 'Oliynyk', 'Lysenko', 'Marchenko', 'Petrenko', 'Hrytsenko'], anglo: 0.35, weight: 0.5, overseas: ['Kyiv', 'Lviv', 'Odesa'], languages: ['Ukrainian (fluent)'] },
  Croatian: { f: ['Ivana', 'Ana', 'Marija', 'Petra', 'Katarina', 'Lucija', 'Mirjana'], m: ['Ivan', 'Josip', 'Marko', 'Tomislav', 'Ante', 'Luka', 'Stjepan', 'Mate'], last: ['Horvat', 'Kovačević', 'Babić', 'Marić', 'Jurić', 'Novak', 'Knežević', 'Vuković', 'Perić', 'Matić', 'Tomić', 'Pavlović', 'Bilić', 'Grgić'], anglo: 0.45, weight: 0.8, overseas: ['Zagreb', 'Split', 'Rijeka'], languages: ['Croatian (conversational)'] },
  Serbian: { f: ['Jelena', 'Milica', 'Snežana', 'Dragana', 'Vesna', 'Tamara', 'Biljana'], m: ['Nikola', 'Stefan', 'Dragan', 'Miloš', 'Aleksandar', 'Zoran', 'Nenad', 'Goran'], last: ['Petrović', 'Jovanović', 'Nikolić', 'Marković', 'Đorđević', 'Stojanović', 'Ilić', 'Stanković', 'Pavlović', 'Milošević', 'Popović', 'Lazić'], anglo: 0.4, weight: 0.6, overseas: ['Belgrade', 'Novi Sad'] },
  Macedonian: { f: ['Biljana', 'Elena', 'Marija', 'Slavica', 'Vesna', 'Daniela'], m: ['Goran', 'Zoran', 'Dimitar', 'Nikola', 'Trajko', 'Vlado'], last: ['Stojanovski', 'Trajkovski', 'Nikolovski', 'Petrovski', 'Dimitrovski', 'Angelovski', 'Ristovski', 'Jovanovski', 'Kostovski', 'Velkovski'], anglo: 0.45, weight: 0.5, overseas: ['Skopje', 'Bitola'] },
  Bosnian: { f: ['Amra', 'Lejla', 'Selma', 'Emina', 'Aida', 'Merima'], m: ['Emir', 'Adnan', 'Haris', 'Senad', 'Mirza', 'Kenan'], last: ['Hodžić', 'Begić', 'Mehmedović', 'Hadžić', 'Delić', 'Karić', 'Omerović', 'Suljić', 'Husić', 'Alić'], anglo: 0.25, weight: 0.3, overseas: ['Sarajevo', 'Tuzla'] },
  Lebanese: { f: ['Leila', 'Yasmin', 'Rania', 'Nadia', 'Maya', 'Rita', 'Joumana', 'Mariam', 'Hiba', 'Layla', 'Nour', 'Carla'], m: ['Tariq', 'Omar', 'Bilal', 'Jihad', 'Elias', 'Charbel', 'Georges', 'Fadi', 'Ziad', 'Karim', 'Ahmad', 'Michel', 'Rami', 'Samir'], last: ['Haddad', 'Nassar', 'Khoury', 'Saleh', 'Hanna', 'Khalil', 'Daher', 'Farah', 'Rahme', 'Abboud', 'Chidiac', 'Issa', 'Sleiman', 'Mansour', 'Kassem', 'Harb', 'Bou-Khalil', 'Saab'], anglo: 0.25, weight: 1.3, overseas: ['Beirut', 'Tripoli', 'Zahle'], languages: ['Arabic (fluent)'] },
  Turkish: { f: ['Elif', 'Zeynep', 'Ayşe', 'Merve', 'Esra', 'Selin', 'Deniz'], m: ['Mehmet', 'Mustafa', 'Emre', 'Burak', 'Can', 'Kemal', 'Serkan', 'Hakan'], last: ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Kılıç', 'Aslan'], anglo: 0.2, weight: 0.6, overseas: ['Istanbul', 'Ankara', 'Izmir'], languages: ['Turkish (fluent)'] },
  Iranian: { f: ['Shirin', 'Parisa', 'Nasrin', 'Mahsa', 'Roya', 'Leila', 'Sara', 'Azadeh'], m: ['Reza', 'Ali', 'Arash', 'Kian', 'Darius', 'Babak', 'Amir', 'Farhad'], last: ['Hosseini', 'Rahimi', 'Mohammadi', 'Karimi', 'Ahmadi', 'Jafari', 'Rezaei', 'Moradi', 'Sadeghi', 'Tehrani', 'Shirazi', 'Farahani'], anglo: 0.2, weight: 0.5, overseas: ['Tehran', 'Shiraz', 'Isfahan'], languages: ['Persian (fluent)'] },
  Afghan: { f: ['Fatima', 'Zahra', 'Mariam', 'Nazanin', 'Farzana', 'Laila'], m: ['Ahmad', 'Mohammad', 'Ali', 'Hamid', 'Najib', 'Farid', 'Rahim'], last: ['Hashimi', 'Ahmadzai', 'Karimi', 'Rahimi', 'Popal', 'Noori', 'Sultani', 'Wardak', 'Haidari', 'Hussaini'], anglo: 0.15, weight: 0.4, overseas: ['Kabul', 'Herat', 'Quetta'], languages: ['Dari (fluent)'] },
  Vietnamese: { f: ['Linh', 'Thanh', 'Mai', 'Lan', 'Hoa', 'Ngoc', 'Thu', 'Huong', 'Trang', 'Anh', 'Phuong', 'Vy'], m: ['Minh', 'Khoa', 'Duc', 'Tuan', 'Hung', 'Long', 'Quang', 'Thanh', 'Huy', 'Bao', 'Nam', 'Dung'], last: ['Nguyen', 'Tran', 'Pham', 'Le', 'Vo', 'Hoang', 'Huynh', 'Phan', 'Vu', 'Dang', 'Bui', 'Do', 'Ho', 'Ngo', 'Duong', 'Ly'], anglo: 0.5, weight: 1.6, overseas: ['Ho Chi Minh City', 'Hanoi', 'Da Nang'], languages: ['Vietnamese (fluent)'] },
  Chinese: { f: ['Mei', 'Xiaoling', 'Jing', 'Yan', 'Hui', 'Lin', 'Ying', 'Wen', 'Fang', 'Xin', 'Qing', 'Shu'], m: ['Wei', 'Jun', 'Hao', 'Jian', 'Ming', 'Lei', 'Chen', 'Yong', 'Tao', 'Bo', 'Zhi', 'Kai'], last: ['Chen', 'Wang', 'Zhang', 'Liu', 'Huang', 'Li', 'Wong', 'Chan', 'Lam', 'Yang', 'Zhao', 'Wu', 'Zhou', 'Xu', 'Sun', 'Ma', 'Lin', 'Tan', 'Ho', 'Cheung', 'Leung', 'Ng', 'Lau', 'Yip'], anglo: 0.55, weight: 2.4, overseas: ['Hong Kong', 'Shanghai', 'Beijing', 'Guangzhou', 'Kuala Lumpur', 'Singapore'], languages: ['Mandarin (fluent)', 'Cantonese (fluent)'] },
  Korean: { f: ['Ji-woo', 'Seo-yeon', 'Min-ji', 'Hye-jin', 'Su-bin', 'Eun-ji', 'Ha-eun'], m: ['Min-jun', 'Ji-hoon', 'Seung-woo', 'Dong-hyun', 'Hyun-woo', 'Joon-ho', 'Tae-yang'], last: ['Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon', 'Jang', 'Lim', 'Han', 'Shin'], anglo: 0.5, weight: 0.6, overseas: ['Seoul', 'Busan'], languages: ['Korean (fluent)'] },
  Japanese: { f: ['Yuki', 'Aiko', 'Hana', 'Sakura', 'Emi', 'Naomi', 'Keiko'], m: ['Hiroshi', 'Kenji', 'Takeshi', 'Daisuke', 'Ryo', 'Kazuki', 'Haruto'], last: ['Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato', 'Yoshida', 'Yamada'], anglo: 0.5, weight: 0.3, overseas: ['Tokyo', 'Osaka'], languages: ['Japanese (fluent)'] },
  Indian: { f: ['Priya', 'Anjali', 'Divya', 'Neha', 'Pooja', 'Kavita', 'Sunita', 'Shreya', 'Ananya', 'Meera', 'Lakshmi', 'Harpreet', 'Simran', 'Aarti'], m: ['Raj', 'Arjun', 'Vikram', 'Rahul', 'Sanjay', 'Amit', 'Rohan', 'Aditya', 'Karan', 'Suresh', 'Harjit', 'Gurpreet', 'Manish', 'Deepak'], last: ['Sharma', 'Singh', 'Gupta', 'Reddy', 'Patel', 'Kumar', 'Iyer', 'Nair', 'Menon', 'Rao', 'Joshi', 'Mehta', 'Malhotra', 'Chopra', 'Kapoor', 'Agarwal', 'Gill', 'Sandhu', 'Pillai', 'Desai'], anglo: 0.15, weight: 2, overseas: ['Mumbai', 'Delhi', 'Bengaluru', 'Chennai', 'Chandigarh', 'Hyderabad'], languages: ['Hindi (fluent)', 'Punjabi (fluent)', 'Tamil (fluent)'] },
  'Sri Lankan': { f: ['Nirmala', 'Dilini', 'Chamari', 'Shanthi', 'Tharushi', 'Anoma', 'Kumari'], m: ['Ruwan', 'Chaminda', 'Nuwan', 'Dinesh', 'Kasun', 'Pradeep', 'Lasith', 'Suren'], last: ['Fernando', 'Perera', 'de Silva', 'Jayasuriya', 'Wickramasinghe', 'Gunawardena', 'Rajapakse', 'Bandara', 'Dissanayake', 'Senanayake', 'Ratnayake', 'Sivakumar'], anglo: 0.2, weight: 0.8, overseas: ['Colombo', 'Kandy', 'Jaffna'], languages: ['Sinhala (fluent)'] },
  Filipino: { f: ['Maria', 'Ana', 'Kristine', 'Joy', 'Rowena', 'Grace', 'Liza', 'Marites', 'Jasmine', 'Angelica'], m: ['Jose', 'Mark', 'John Paul', 'Rodel', 'Arnel', 'Jerome', 'Paolo', 'Ramon', 'Christian', 'Jun'], last: ['Santos', 'Reyes', 'Garcia', 'Cruz', 'Bautista', 'Mendoza', 'Ramos', 'Aquino', 'Villanueva', 'Dela Cruz', 'Castillo', 'Navarro', 'Fernandez', 'Torres', 'Domingo'], anglo: 0.4, weight: 1.2, overseas: ['Manila', 'Cebu', 'Davao'], languages: ['Tagalog (fluent)'] },
  Indonesian: { f: ['Dewi', 'Sari', 'Putri', 'Ayu', 'Rina', 'Wulan'], m: ['Budi', 'Agus', 'Adi', 'Rizal', 'Hendra', 'Bayu'], last: ['Santoso', 'Wijaya', 'Hidayat', 'Kusuma', 'Pratama', 'Setiawan', 'Gunawan', 'Halim', 'Saputra', 'Susanto'], anglo: 0.3, weight: 0.4, overseas: ['Jakarta', 'Surabaya', 'Denpasar'], languages: ['Bahasa Indonesia (fluent)'] },
  'New Zealander': { f: A_F, m: A_M, last: [...A_LAST.slice(0, 50), 'McKenzie', 'Burgess', 'Shaw', 'Kemp'], weight: 1.4, overseas: ['Auckland', 'Wellington', 'Christchurch', 'Dunedin'] },
  Māori: {
    f: ['Aroha', 'Mere', 'Hana', 'Anahera', 'Kahurangi', 'Mereana', 'Ngaire', 'Huia', 'Tui', 'Moana', 'Ataahua', 'Hinemoa', 'Te Aroha', 'Marama', 'Kiri', 'Wikitoria', 'Riana', 'Awhina', 'Manaia', 'Tia'],
    m: ['Wiremu', 'Hemi', 'Rawiri', 'Tama', 'Nikau', 'Tāne', 'Rangi', 'Matiu', 'Hone', 'Tamati', 'Kauri', 'Wairangi', 'Tipene', 'Ihaia', 'Paora', 'Te Rangi', 'Mikaere', 'Hēmi', 'Rēweti', 'Arana'],
    last: ['Ngata', 'Parata', 'Tipene', 'Wihongi', 'Tawhiri', 'Rewiti', 'Hohaia', 'Paora', 'Te Rangi', 'Ruatapu', 'Horomona', 'Tamihana', 'Rapana', 'Pōmare', 'Ratima', 'Herewini', 'Kereama', 'Te Whata', 'Tuhiwai', 'Mahuika', 'Harawira', 'Te Aho', 'Karaka', 'Moana', 'Walker', 'Smith', 'Tuhoe', 'Rangihau', 'Whaanga', 'Hapeta'],
    anglo: 0.35,
    weight: 0.6,
    overseas: ['Auckland', 'Rotorua', 'Hamilton'],
  },
  'Pacific Islander': { f: ['Mele', 'Ana', 'Losana', 'Salote', 'Sina', 'Litia', 'Fiapaipai', 'Seini'], m: ['Sione', 'Tevita', 'Viliami', 'Semisi', 'Ioane', 'Isileli', 'Maika', 'Pita'], last: ['Tuilagi', 'Fifita', 'Taufa', 'Tupou', 'Vainikolo', 'Latu', 'Folau', 'Leota', 'Faleolo', 'Mataafa', 'Naivalu', 'Tuqiri', 'Havili', 'Moala'], anglo: 0.3, weight: 0.8, overseas: ['Suva', 'Apia', "Nuku'alofa", 'Port Moresby'] },
  'South Sudanese': { f: ['Ayen', 'Nyandeng', 'Achol', 'Abuk', 'Adut', 'Nyibol', 'Akuol'], m: ['Deng', 'Garang', 'Majok', 'Akech', 'Mabior', 'Kuol', 'Thon', 'Malual'], last: ['Deng', 'Garang', 'Majok', 'Akech', 'Bol', 'Kuol', 'Ajak', 'Manyang', 'Chol', 'Mayen', 'Machar', 'Akol'], anglo: 0.15, weight: 0.5, overseas: ['Juba', 'Nairobi', 'Khartoum'] },
  'West African': { f: ['Ngozi', 'Aisha', 'Chiamaka', 'Adaeze', 'Ama', 'Efua', 'Folake'], m: ['Kwame', 'Chinedu', 'Kofi', 'Emeka', 'Tunde', 'Yaw', 'Obinna'], last: ['Okafor', 'Mensah', 'Adeyemi', 'Okonkwo', 'Asante', 'Boateng', 'Eze', 'Nwosu', 'Owusu', 'Balogun'], anglo: 0.3, weight: 0.4, overseas: ['Lagos', 'Accra', 'Abuja'] },
  'South African': { f: [...A_F.slice(0, 30), 'Annelie', 'Marike', 'Thandi', 'Zanele'], m: [...A_M.slice(0, 30), 'Pieter', 'Riaan', 'Johan', 'Sipho'], last: ['van der Merwe', 'Botha', 'du Plessis', 'Pretorius', 'Nel', 'Venter', 'Steyn', 'Coetzee', 'Smit', 'Kruger', 'van Wyk', 'Naidoo', 'Ndlovu', 'Jacobs'], anglo: 0.7, weight: 0.8, overseas: ['Johannesburg', 'Cape Town', 'Durban', 'Pretoria'] },
  // the United States (weights for an American game are set in engine/people)
  'African American': {
    f: ['Jasmine', 'Aaliyah', 'Monique', 'Imani', 'Brianna', 'Danielle', 'Tiffany', 'Keisha', 'Alicia', 'Kendra', 'Gloria', 'Denise', 'Angela', 'Simone', 'Maya', 'Nia', 'Latoya', 'Ebony', 'Crystal', 'Erica', 'Shanice', 'Valerie', 'Yolanda', 'Joyce'],
    m: ['Marcus', 'Darnell', 'Andre', 'Jamal', 'Terrence', 'Malik', 'Darius', 'Cedric', 'Reginald', 'Jerome', 'Isaiah', 'Elijah', 'Xavier', 'Corey', 'Derrick', 'Lamar', 'Calvin', 'Kevin', 'Jalen', 'Byron', 'Maurice', 'Wendell', 'Raymond', 'Curtis'],
    last: ['Washington', 'Jefferson', 'Jackson', 'Johnson', 'Williams', 'Brown', 'Davis', 'Harris', 'Robinson', 'Coleman', 'Banks', 'Freeman', 'Booker', 'Mitchell', 'Carter', 'Simmons', 'Jenkins', 'Bryant', 'Hayes', 'Gaines', 'Wallace', 'Pryor', 'Dixon', 'Tolliver', 'Battle', 'Holloway', 'Gilliam', 'Whitfield'],
    weight: 0,
  },
  Hispanic: {
    f: ['María', 'Guadalupe', 'Alejandra', 'Daniela', 'Verónica', 'Rosa', 'Yesenia', 'Leticia', 'Marisol', 'Gabriela', 'Sofía', 'Valeria', 'Adriana', 'Lorena', 'Elena', 'Claudia', 'Isabel', 'Carmen', 'Ana', 'Paola'],
    m: ['José', 'Juan', 'Luis', 'Carlos', 'Miguel', 'Jorge', 'Alejandro', 'Ricardo', 'Eduardo', 'Rafael', 'Javier', 'Héctor', 'Rubén', 'Andrés', 'Mateo', 'Diego', 'Fernando', 'Joaquín', 'Raúl', 'Victor'],
    last: ['García', 'Rodríguez', 'Martínez', 'Hernández', 'López', 'González', 'Pérez', 'Sánchez', 'Ramírez', 'Torres', 'Flores', 'Rivera', 'Gómez', 'Díaz', 'Reyes', 'Cruz', 'Morales', 'Ortiz', 'Gutiérrez', 'Chávez', 'Ramos', 'Castillo', 'Vásquez', 'Salazar', 'Mendoza', 'Delgado', 'Castro', 'Aguilar', 'Herrera', 'Medina'],
    languages: ['Spanish (fluent)'],
    weight: 0,
  },
  'Anglo-American': {
    f: ['Emily', 'Ashley', 'Jessica', 'Sarah', 'Amanda', 'Megan', 'Lauren', 'Brittany', 'Kayla', 'Hannah', 'Abigail', 'Madison', 'Elizabeth', 'Katherine', 'Rebecca', 'Jennifer', 'Heather', 'Melissa', 'Stephanie', 'Amy', 'Courtney', 'Kelsey', 'Morgan', 'Haley', 'Shannon', 'Kimberly', 'Lindsey', 'Mallory', 'Tara', 'Whitney'],
    m: ['Michael', 'Christopher', 'Matthew', 'Joshua', 'Andrew', 'Tyler', 'Brandon', 'Justin', 'Ryan', 'Zachary', 'Austin', 'Cody', 'Kyle', 'Jacob', 'Dustin', 'Travis', 'Bradley', 'Chad', 'Brent', 'Garrett', 'Jeffrey', 'Scott', 'Greg', 'Todd', 'Wesley', 'Hunter', 'Chase', 'Logan', 'Derek', 'Clay'],
    last: ['Smith', 'Miller', 'Wilson', 'Anderson', 'Taylor', 'Thomas', 'Moore', 'Martin', 'Thompson', 'White', 'Clark', 'Lewis', 'Walker', 'Hall', 'Allen', 'Young', 'King', 'Wright', 'Hill', 'Scott', 'Green', 'Adams', 'Baker', 'Nelson', 'Campbell', 'Parker', 'Evans', 'Edwards', 'Collins', 'Stewart', 'Morris', 'Rogers', 'Cook', 'Morgan', 'Bell', 'Cooper', 'Peterson', 'Bailey', 'Reed', 'Kelly', 'Howard', 'Cox', 'Ward', 'Richardson', 'Watson', 'Brooks', 'Wood', 'James', 'Bennett', 'Gray', 'Hughes', 'Price', 'Sanders', 'Myers', 'Long', 'Ross', 'Foster', 'Powell', 'Jenkins', 'Perry', 'Russell', 'Sullivan', 'Fisher', 'Henderson', 'Coleman', 'Patterson', 'Hamilton', 'Graham', 'Reynolds', 'Wallace', 'Cole', 'West', 'Jordan', 'Owens', 'Ellis', 'Harrison', 'Gibson', 'McDonald', 'Marshall', 'Wells', 'Simpson', 'Stone', 'Tucker', 'Hunt', 'Crawford', 'Boyd', 'Mason', 'Warren', 'Dixon', 'Burns', 'Gordon', 'Shaw', 'Holmes', 'Rice', 'Hunter', 'Black', 'Daniels', 'Palmer', 'Mills', 'Hicks', 'Ferguson', 'Snyder', 'Hoffman', 'Schmidt', 'Becker', 'Wagner', 'Kowalski', 'Novak', 'Larson', 'Olson', 'Hansen'],
    weight: 0,
  },
  'French-Canadian': {
    f: ['Isabelle', 'Geneviève', 'Mélanie', 'Nathalie', 'Julie', 'Marie-Ève', 'Catherine', 'Sophie', 'Valérie', 'Annie', 'Caroline', 'Émilie', 'Josée', 'Chantal', 'Sylvie', 'Véronique', 'Stéphanie', 'Audrey', 'Karine', 'Marie-Claude'],
    m: ['Jean-François', 'Mathieu', 'Martin', 'François', 'Sébastien', 'Éric', 'Patrick', 'Stéphane', 'Simon', 'Alexandre', 'Philippe', 'Louis', 'Pierre-Luc', 'Guillaume', 'Marc-André', 'Yves', 'Benoît', 'Jean', 'Denis', 'Gabriel'],
    last: ['Tremblay', 'Gagnon', 'Roy', 'Côté', 'Bouchard', 'Gauthier', 'Morin', 'Lavoie', 'Fortin', 'Gagné', 'Ouellet', 'Pelletier', 'Bélanger', 'Lévesque', 'Bergeron', 'Leblanc', 'Paquette', 'Girard', 'Simard', 'Boucher', 'Caron', 'Beaulieu', 'Cloutier', 'Dubé', 'Poirier', 'Fournier', 'Lapointe', 'Leclerc', 'Lefebvre', 'Poulin', 'Thibault', 'St-Pierre', 'Nadeau', 'Martel', 'Gilbert', 'Hébert', 'Desjardins', 'Vachon', 'Labelle', 'Dufour'],
    languages: ['French (native)'],
    weight: 0,
  },
  'First Nations': {
    f: ['Wanda', 'Mary', 'Cheryl', 'Angela', 'Carol', 'Ashley', 'Kayla', 'Shannon', 'Nicole', 'Dawn'],
    m: ['Wab', 'Joseph', 'Cody', 'Wayne', 'Robert', 'Darren', 'Ryan', 'Clayton', 'Ernie', 'Kevin'],
    last: ['Bellegarde', 'Kinew', 'Fontaine', 'Littlechild', 'Desjarlais', 'Cardinal', 'Thunder', 'Bear', 'Sinclair', 'Courchene', 'Starblanket', 'Morin', 'Grey Eyes', 'Okemaw', 'Ross'],
    languages: ['Cree (conversational)', 'Ojibwe (conversational)'],
    weight: 0,
  },
  Other: { f: A_F, m: A_M, last: A_LAST, weight: 0.3 },
};

/** Gender-neutral given names (any heritage). */
export const NEUTRAL_FIRST = ['Alex', 'Sam', 'Jordan', 'Riley', 'Charlie', 'Quinn', 'Rowan', 'Frankie', 'Jesse', 'Kai', 'Ashley', 'Robin', 'Morgan', 'Jamie', 'Taylor', 'Casey', 'Ari', 'Sasha', 'Remy', 'Emerson'];
