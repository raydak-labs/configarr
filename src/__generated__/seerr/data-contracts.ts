/* eslint-disable */
/* tslint:disable */
// @ts-nocheck
/*
 * ---------------------------------------------------------------
 * ## THIS FILE WAS GENERATED VIA SWAGGER-TYPESCRIPT-API        ##
 * ##                                                           ##
 * ## AUTHOR: acacode                                           ##
 * ## SOURCE: https://github.com/acacode/swagger-typescript-api ##
 * ---------------------------------------------------------------
 */

export interface Blocklist {
  /** @example 1 */
  tmdbId?: number;
  title?: string;
  media?: MediaInfo;
  /** @example 1 */
  userId?: number;
}

export interface WatchlistRequest {
  /** @example 1 */
  tmdbId: number;
  mediaType: "movie" | "tv";
  ratingKey?: string;
  title?: string;
}

export interface Watchlist {
  /** @example 1 */
  id?: number;
  /** @example 1 */
  tmdbId?: number;
  ratingKey?: string;
  type?: string;
  title?: string;
  media?: MediaInfo;
  /** @example "2020-09-12T10:00:27.000Z" */
  createdAt?: string;
  /** @example "2020-09-12T10:00:27.000Z" */
  updatedAt?: string;
  requestedBy?: User;
}

export interface User {
  /** @example 1 */
  id: number;
  /** @example "hey@itsme.com" */
  email: string;
  username?: string;
  plexUsername?: string;
  plexToken?: string;
  jellyfinAuthToken?: string;
  /** @example 1 */
  userType?: number;
  /** @example 0 */
  permissions?: number;
  avatar?: string;
  /** @example "2020-09-02T05:02:23.000Z" */
  createdAt: string;
  /** @example "2020-09-02T05:02:23.000Z" */
  updatedAt: string;
  /** @example 5 */
  requestCount?: number;
}

export interface UserSettings {
  /** @example "Mr User" */
  username?: string | null;
  /** @example "user@example.com" */
  email?: string;
  /** @example "en" */
  locale?: string | null;
  /** @example "US" */
  discoverRegion?: string | null;
  /** @example "US" */
  streamingRegion?: string | null;
  /** @example "en" */
  originalLanguage?: string | null;
  /**
   * Maximum number of movie requests allowed
   * @example 10
   */
  movieQuotaLimit?: number | null;
  /**
   * Time period in days for movie quota
   * @example 30
   */
  movieQuotaDays?: number | null;
  /**
   * Maximum number of TV requests allowed
   * @example 5
   */
  tvQuotaLimit?: number | null;
  /**
   * Time period in days for TV quota
   * @example 14
   */
  tvQuotaDays?: number | null;
  /**
   * Global movie quota days setting
   * @example 30
   */
  globalMovieQuotaDays?: number | null;
  /**
   * Global movie quota limit setting
   * @example 10
   */
  globalMovieQuotaLimit?: number | null;
  /**
   * Global TV quota limit setting
   * @example 5
   */
  globalTvQuotaLimit?: number | null;
  /**
   * Global TV quota days setting
   * @example 14
   */
  globalTvQuotaDays?: number | null;
  /**
   * Enable watchlist sync for movies
   * @example true
   */
  watchlistSyncMovies?: boolean | null;
  /**
   * Enable watchlist sync for TV
   * @example false
   */
  watchlistSyncTv?: boolean | null;
}

export interface MainSettings {
  apiKey?: string;
  /** @example "en" */
  appLanguage?: string;
  /** @example "Seerr" */
  applicationTitle?: string;
  /** @example "https://os.example.com" */
  applicationUrl?: string;
  /** @example false */
  hideAvailable?: boolean;
  /** @example false */
  hideRequested?: boolean;
  /** @example false */
  partialRequestsEnabled?: boolean;
  /** @example true */
  localLogin?: boolean;
  /** @example 1 */
  mediaServerType?: number;
  /** @example true */
  newPlexLogin?: boolean;
  /** @example 32 */
  defaultPermissions?: number;
  /** @example false */
  enableSpecialEpisodes?: boolean;
  /** @example false */
  versionCheck?: boolean;
}

export interface NetworkSettings {
  /** @example false */
  csrfProtection?: boolean;
  /** @example false */
  forceIpv4First?: boolean;
  /** @example false */
  trustProxy?: boolean;
  proxy?: {
    /** @example false */
    enabled?: boolean;
    /** @example "" */
    hostname?: string;
    /** @example 8080 */
    port?: number;
    /** @example false */
    useSsl?: boolean;
    /** @example "" */
    user?: string;
    /** @example "" */
    password?: string;
    /** @example "" */
    bypassFilter?: string;
    /** @example true */
    bypassLocalAddresses?: boolean;
  };
  dnsCache?: {
    /** @example false */
    enabled?: boolean;
    /** @example 0 */
    forceMinTtl?: number;
    /** @example -1 */
    forceMaxTtl?: number;
  };
}

export interface PlexLibrary {
  id: string;
  /** @example "Movies" */
  name: string;
  /** @example false */
  enabled: boolean;
}

export interface PlexSettings {
  /** @example "Main Server" */
  name: string;
  /** @example "1234123412341234" */
  machineId: string;
  /** @example "127.0.0.1" */
  ip: string;
  /** @example 32400 */
  port: number;
  useSsl?: boolean | null;
  libraries?: PlexLibrary[];
  /** @example "https://app.plex.tv/desktop" */
  webAppUrl?: string | null;
}

export interface PlexConnection {
  /** @example "https" */
  protocol: string;
  /** @example "127.0.0.1" */
  address: string;
  /** @example 32400 */
  port: number;
  /** @example "https://127-0-0-1.2ab6ce1a093d465e910def96cf4e4799.plex.direct:32400" */
  uri: string;
  /** @example true */
  local: boolean;
  /** @example 200 */
  status?: number;
  /** @example "OK" */
  message?: string;
}

export interface PlexDevice {
  /** @example "My Plex Server" */
  name: string;
  /** @example "Plex Media Server" */
  product: string;
  /** @example "1.21" */
  productVersion: string;
  /** @example "Linux" */
  platform: string;
  /** @example "default/linux/amd64/17.1/systemd" */
  platformVersion?: string;
  /** @example "PC" */
  device: string;
  /** @example "85a943ce-a0cc-4d2a-a4ec-f74f06e40feb" */
  clientIdentifier: string;
  /** @example "2021-01-01T00:00:00.000Z" */
  createdAt: string;
  /** @example "2021-01-01T00:00:00.000Z" */
  lastSeenAt: string;
  provides: string[];
  /** @example true */
  owned: boolean;
  /** @example "12345" */
  ownerID?: string;
  /** @example true */
  home?: boolean;
  /** @example "xyzabc" */
  sourceTitle?: string;
  /** @example "supersecretaccesstoken" */
  accessToken?: string;
  /** @example "127.0.0.1" */
  publicAddress?: string;
  /** @example true */
  httpsRequired?: boolean;
  /** @example true */
  synced?: boolean;
  /** @example true */
  relay?: boolean;
  /** @example false */
  dnsRebindingProtection?: boolean;
  /** @example false */
  natLoopbackSupported?: boolean;
  /** @example false */
  publicAddressMatches?: boolean;
  /** @example true */
  presence?: boolean;
  connection: PlexConnection[];
}

export interface JellyfinLibrary {
  id: string;
  /** @example "Movies" */
  name: string;
  /** @example false */
  enabled: boolean;
}

export interface JellyfinSettings {
  /** @example "Main Server" */
  name?: string;
  /** @example "http://my.jellyfin.host" */
  hostname?: string;
  /** @example "http://my.jellyfin.host" */
  externalHostname?: string;
  /** @example "http://my.jellyfin.host/web/index.html#!/forgotpassword.html" */
  jellyfinForgotPasswordUrl?: string;
  /** @example "admin" */
  adminUser?: string;
  /** @example "mypassword" */
  adminPass?: string;
  libraries?: JellyfinLibrary[];
  serverID?: string;
}

export interface MetadataSettings {
  settings?: {
    /** @example "tvdb" */
    tv?: "tvdb" | "tmdb";
    /** @example "tvdb" */
    anime?: "tvdb" | "tmdb";
  };
}

export interface TautulliSettings {
  /** @example "tautulli.example.com" */
  hostname?: string | null;
  /** @example 8181 */
  port?: number | null;
  useSsl?: boolean | null;
  apiKey?: string | null;
  externalUrl?: string | null;
}

export interface RadarrSettings {
  /** @example 0 */
  id?: number;
  /** @example "Radarr Main" */
  name: string;
  /** @example "127.0.0.1" */
  hostname: string;
  /** @example 7878 */
  port: number;
  /** @example "exampleapikey" */
  apiKey: string;
  /** @example false */
  useSsl: boolean;
  baseUrl?: string;
  /** @example 1 */
  activeProfileId: number;
  /** @example "720p/1080p" */
  activeProfileName: string;
  /** @example "/movies" */
  activeDirectory: string;
  /** @example false */
  is4k: boolean;
  /** @example "In Cinema" */
  minimumAvailability: string;
  /** @example false */
  isDefault: boolean;
  /** @example "http://radarr.example.com" */
  externalUrl?: string;
  /** @example false */
  syncEnabled?: boolean;
  /** @example false */
  preventSearch?: boolean;
}

export interface SonarrSettings {
  /** @example 0 */
  id?: number;
  /** @example "Sonarr Main" */
  name: string;
  /** @example "127.0.0.1" */
  hostname: string;
  /** @example 8989 */
  port: number;
  /** @example "exampleapikey" */
  apiKey: string;
  /** @example false */
  useSsl: boolean;
  baseUrl?: string;
  /** @example 1 */
  activeProfileId: number;
  /** @example "720p/1080p" */
  activeProfileName: string;
  /** @example "/tv/" */
  activeDirectory: string;
  /** @example 1 */
  activeLanguageProfileId?: number;
  activeAnimeProfileId?: number | null;
  activeAnimeLanguageProfileId?: number | null;
  /** @example "720p/1080p" */
  activeAnimeProfileName?: string | null;
  activeAnimeDirectory?: string | null;
  /** @example false */
  is4k: boolean;
  /** @example false */
  enableSeasonFolders: boolean;
  /** @example false */
  isDefault: boolean;
  /** @example "http://radarr.example.com" */
  externalUrl?: string;
  /** @example false */
  syncEnabled?: boolean;
  /** @example false */
  preventSearch?: boolean;
}

export interface ServarrTag {
  /** @example 1 */
  id?: number;
  /** @example "A Label" */
  label?: string;
}

export interface PublicSettings {
  /** @example false */
  initialized: boolean;
  /**
   * Instance Plex OAuth client identifier
   * @format uuid
   * @example "6919275e-142a-48d8-be6b-93594cbd4626"
   */
  plexClientIdentifier: string;
}

export interface MovieResult {
  /** @example 1234 */
  id: number;
  mediaType: string;
  /** @example 10 */
  popularity?: number;
  posterPath?: string;
  backdropPath?: string;
  voteCount?: number;
  voteAverage?: number;
  genreIds?: number[];
  /** @example "Overview of the movie" */
  overview?: string;
  /** @example "en" */
  originalLanguage?: string;
  /** @example "Movie Title" */
  title: string;
  /** @example "Original Movie Title" */
  originalTitle?: string;
  releaseDate?: string;
  /** @example false */
  adult?: boolean;
  /** @example false */
  video?: boolean;
  mediaInfo?: MediaInfo;
}

export interface TvResult {
  /** @example 1234 */
  id?: number;
  mediaType?: string;
  /** @example 10 */
  popularity?: number;
  posterPath?: string;
  backdropPath?: string;
  voteCount?: number;
  voteAverage?: number;
  genreIds?: number[];
  /** @example "Overview of the movie" */
  overview?: string;
  /** @example "en" */
  originalLanguage?: string;
  /** @example "TV Show Name" */
  name?: string;
  /** @example "Original TV Show Name" */
  originalName?: string;
  originCountry?: string[];
  firstAirDate?: string;
  mediaInfo?: MediaInfo;
}

export interface PersonResult {
  /** @example 12345 */
  id?: number;
  profilePath?: string;
  /** @example false */
  adult?: boolean;
  /** @default "person" */
  mediaType?: string;
  knownFor?: (MovieResult | TvResult)[];
}

export interface Genre {
  /** @example 1 */
  id?: number;
  /** @example "Adventure" */
  name?: string;
}

export interface Company {
  /** @example 1 */
  id?: number;
  logo_path?: string | null;
  name?: string;
}

export interface ProductionCompany {
  /** @example 1 */
  id?: number;
  logoPath?: string | null;
  originCountry?: string;
  name?: string;
}

export interface Network {
  /** @example 1 */
  id?: number;
  logoPath?: string | null;
  originCountry?: string;
  name?: string;
}

export interface RelatedVideo {
  /** @example "https://www.youtube.com/watch?v=9qhL2_UxXM0/" */
  url?: string;
  /** @example "9qhL2_UxXM0" */
  key?: string;
  /** @example "Trailer for some movie (1978)" */
  name?: string;
  /** @example 1080 */
  size?: number;
  /** @example "Trailer" */
  type?: "Clip" | "Teaser" | "Trailer" | "Featurette" | "Opening Credits" | "Behind the Scenes" | "Bloopers";
  site?: "YouTube";
}

export interface MovieDetails {
  /** @example 123 */
  id?: number;
  /** @example "tt123" */
  imdbId?: string;
  adult?: boolean;
  backdropPath?: string;
  posterPath?: string;
  /** @example 1000000 */
  budget?: number;
  genres?: Genre[];
  homepage?: string;
  relatedVideos?: RelatedVideo[];
  originalLanguage?: string;
  originalTitle?: string;
  overview?: string;
  popularity?: number;
  productionCompanies?: ProductionCompany[];
  productionCountries?: {
    iso_3166_1?: string;
    name?: string;
  }[];
  releaseDate?: string;
  releases?: {
    results?: {
      /** @example "US" */
      iso_3166_1?: string;
      rating?: string | null;
      release_dates?: {
        /** @example "PG-13" */
        certification?: string;
        iso_639_1?: string | null;
        /** @example "Blu ray" */
        note?: string | null;
        /** @example "2017-07-12T00:00:00.000Z" */
        release_date?: string;
        /** @example 1 */
        type?: number;
      }[];
    }[];
  };
  revenue?: number | null;
  runtime?: number;
  spokenLanguages?: SpokenLanguage[];
  status?: string;
  tagline?: string;
  title?: string;
  video?: boolean;
  voteAverage?: number;
  voteCount?: number;
  credits?: {
    cast?: Cast[];
    crew?: Crew[];
  };
  collection?: {
    /** @example 1 */
    id?: number;
    /** @example "A collection" */
    name?: string;
    posterPath?: string;
    backdropPath?: string;
  };
  externalIds?: ExternalIds;
  mediaInfo?: MediaInfo;
  watchProviders?: WatchProviders[];
}

export interface Episode {
  id?: number;
  name?: string;
  airDate?: string | null;
  episodeNumber?: number;
  overview?: string;
  productionCode?: string;
  seasonNumber?: number;
  showId?: number;
  stillPath?: string | null;
  voteAverage?: number;
  voteCount?: number;
}

export interface Season {
  id?: number;
  airDate?: string | null;
  episodeCount?: number;
  name?: string;
  overview?: string;
  posterPath?: string;
  seasonNumber?: number;
  episodes?: Episode[];
}

export interface TvDetails {
  /** @example 123 */
  id?: number;
  backdropPath?: string;
  posterPath?: string;
  contentRatings?: {
    results?: {
      /** @example "US" */
      iso_3166_1?: string;
      /** @example "TV-14" */
      rating?: string;
    }[];
  };
  createdBy?: {
    id?: number;
    name?: string;
    gender?: number;
    profilePath?: string | null;
  }[];
  episodeRunTime?: number[];
  firstAirDate?: string;
  genres?: Genre[];
  homepage?: string;
  inProduction?: boolean;
  languages?: string[];
  lastAirDate?: string;
  lastEpisodeToAir?: Episode;
  name?: string;
  nextEpisodeToAir?: Episode;
  networks?: ProductionCompany[];
  numberOfEpisodes?: number;
  numberOfSeason?: number;
  originCountry?: string[];
  originalLanguage?: string;
  originalName?: string;
  overview?: string;
  popularity?: number;
  productionCompanies?: ProductionCompany[];
  productionCountries?: {
    iso_3166_1?: string;
    name?: string;
  }[];
  spokenLanguages?: SpokenLanguage[];
  seasons?: Season[];
  status?: string;
  tagline?: string;
  type?: string;
  voteAverage?: number;
  voteCount?: number;
  credits?: {
    cast?: Cast[];
    crew?: Crew[];
  };
  externalIds?: ExternalIds;
  keywords?: Keyword[];
  mediaInfo?: MediaInfo;
  watchProviders?: WatchProviders[];
}

export interface MediaRequest {
  /** @example 123 */
  id: number;
  /**
   * Status of the request. 1 = PENDING APPROVAL, 2 = APPROVED, 3 = DECLINED
   * @example 0
   */
  status: number;
  media?: MediaInfo;
  /** @example "2020-09-12T10:00:27.000Z" */
  createdAt?: string;
  /** @example "2020-09-12T10:00:27.000Z" */
  updatedAt?: string;
  requestedBy?: User;
  modifiedBy?: User | string | null;
  /** @example false */
  is4k?: boolean;
  serverId?: number;
  profileId?: number;
  rootFolder?: string;
  /**
   * If true, this request will not count against the user's quota. Requires MANAGE_REQUESTS permission.
   * @example false
   */
  ignoreQuota?: boolean;
}

export interface MediaInfo {
  id?: number;
  tmdbId?: number;
  tvdbId?: number | null;
  /**
   * Availability of the media. 1 = `UNKNOWN`, 2 = `PENDING`, 3 = `PROCESSING`, 4 = `PARTIALLY_AVAILABLE`, 5 = `AVAILABLE`, 6 = `DELETED`
   * @example 0
   */
  status?: number;
  requests?: MediaRequest[];
  /** @example "2020-09-12T10:00:27.000Z" */
  createdAt?: string;
  /** @example "2020-09-12T10:00:27.000Z" */
  updatedAt?: string;
}

export interface Cast {
  /** @example 123 */
  id?: number;
  /** @example 1 */
  castId?: number;
  /** @example "Some Character Name" */
  character?: string;
  creditId?: string;
  gender?: number;
  /** @example "Some Persons Name" */
  name?: string;
  order?: number;
  profilePath?: string | null;
}

export interface Crew {
  /** @example 123 */
  id?: number;
  creditId?: string;
  gender?: number;
  /** @example "Some Persons Name" */
  name?: string;
  job?: string;
  department?: string;
  profilePath?: string | null;
}

export interface ExternalIds {
  facebookId?: string | null;
  freebaseId?: string | null;
  freebaseMid?: string | null;
  imdbId?: string | null;
  instagramId?: string | null;
  tvdbId?: number | null;
  tvrageId?: number | null;
  twitterId?: string | null;
}

export interface ServiceProfile {
  /** @example 1 */
  id?: number;
  /** @example "720p/1080p" */
  name?: string;
}

export interface PageInfo {
  /** @example 1 */
  page?: number;
  /** @example 10 */
  pages?: number;
  /** @example 100 */
  results?: number;
}

export interface DiscordSettings {
  /** @example false */
  enabled?: boolean;
  /** @example 2 */
  types?: number;
  options?: {
    botUsername?: string;
    botAvatarUrl?: string;
    webhookUrl?: string;
    webhookRoleId?: string;
    enableMentions?: boolean;
  };
}

export interface SlackSettings {
  /** @example false */
  enabled?: boolean;
  /** @example 2 */
  types?: number;
  options?: {
    webhookUrl?: string;
  };
}

export interface WebPushSettings {
  /** @example false */
  enabled?: boolean;
  /** @example 2 */
  types?: number;
}

export interface WebhookSettings {
  /** @example false */
  enabled?: boolean;
  /** @example 2 */
  types?: number;
  options?: {
    webhookUrl?: string;
    authHeader?: string;
    jsonPayload?: string;
    /** @example false */
    supportVariables?: boolean;
  };
}

export interface TelegramSettings {
  /** @example false */
  enabled?: boolean;
  /** @example 2 */
  types?: number;
  options?: {
    botUsername?: string;
    botAPI?: string;
    chatId?: string;
    messageThreadId?: string;
    sendSilently?: boolean;
  };
}

export interface PushbulletSettings {
  /** @example false */
  enabled?: boolean;
  /** @example 2 */
  types?: number;
  options?: {
    accessToken?: string;
    channelTag?: string | null;
  };
}

export interface PushoverSettings {
  /** @example false */
  enabled?: boolean;
  /** @example 2 */
  types?: number;
  options?: {
    accessToken?: string;
    userToken?: string;
    sound?: string;
  };
}

export interface GotifySettings {
  /** @example false */
  enabled?: boolean;
  /** @example 2 */
  types?: number;
  options?: {
    url?: string;
    token?: string;
  };
}

export interface NtfySettings {
  /** @example false */
  enabled?: boolean;
  /** @example 2 */
  types?: number;
  options?: {
    url?: string;
    topic?: string;
    tags?: string;
    authMethodUsernamePassword?: boolean;
    username?: string;
    password?: string;
    authMethodToken?: boolean;
    token?: string;
    priority?: number;
    locale?: string;
  };
}

export interface NotificationEmailSettings {
  /** @example false */
  enabled?: boolean;
  /** @example 2 */
  types?: number;
  options?: {
    /** @example "no-reply@example.com" */
    emailFrom?: string;
    /** @example "Seerr" */
    senderName?: string;
    /** @example "127.0.0.1" */
    smtpHost?: string;
    /** @example 465 */
    smtpPort?: number;
    /** @example false */
    secure?: boolean;
    /** @example false */
    ignoreTls?: boolean;
    /** @example false */
    requireTls?: boolean;
    authUser?: string | null;
    authPass?: string | null;
    /** @example false */
    allowSelfSigned?: boolean;
  };
}

export interface Job {
  /** @example "job-name" */
  id?: string;
  type?: "process" | "command";
  interval?: "short" | "long" | "fixed";
  /** @example "A Job Name" */
  name?: string;
  /** @example "2020-09-02T05:02:23.000Z" */
  nextExecutionTime?: string;
  /** @example false */
  running?: boolean;
}

export interface PersonDetails {
  /** @example 1 */
  id?: number;
  name?: string;
  deathday?: string;
  knownForDepartment?: string;
  alsoKnownAs?: string[];
  gender?: string;
  biography?: string;
  popularity?: string;
  placeOfBirth?: string;
  profilePath?: string;
  adult?: boolean;
  imdbId?: string;
  homepage?: string;
}

export interface CreditCast {
  /** @example 1 */
  id?: number;
  originalLanguage?: string;
  episodeCount?: number;
  overview?: string;
  originCountry?: string[];
  originalName?: string;
  voteCount?: number;
  name?: string;
  mediaType?: string;
  popularity?: number;
  creditId?: string;
  backdropPath?: string;
  firstAirDate?: string;
  voteAverage?: number;
  genreIds?: number[];
  posterPath?: string;
  originalTitle?: string;
  video?: boolean;
  title?: string;
  adult?: boolean;
  releaseDate?: string;
  character?: string;
  mediaInfo?: MediaInfo;
}

export interface CreditCrew {
  /** @example 1 */
  id?: number;
  originalLanguage?: string;
  episodeCount?: number;
  overview?: string;
  originCountry?: string[];
  originalName?: string;
  voteCount?: number;
  name?: string;
  mediaType?: string;
  popularity?: number;
  creditId?: string;
  backdropPath?: string;
  firstAirDate?: string;
  voteAverage?: number;
  genreIds?: number[];
  posterPath?: string;
  originalTitle?: string;
  video?: boolean;
  title?: string;
  adult?: boolean;
  releaseDate?: string;
  department?: string;
  job?: string;
  mediaInfo?: MediaInfo;
}

export interface Keyword {
  /** @example 1 */
  id?: number;
  /** @example "anime" */
  name?: string;
}

export interface SpokenLanguage {
  /** @example "English" */
  englishName?: string | null;
  /** @example "en" */
  iso_639_1?: string;
  /** @example "English" */
  name?: string;
}

export interface Collection {
  /** @example 123 */
  id?: number;
  /** @example "A Movie Collection" */
  name?: string;
  /** @example "Overview of collection" */
  overview?: string;
  posterPath?: string;
  backdropPath?: string;
  parts?: MovieResult[];
}

export interface SonarrSeries {
  /** @example "COVID-25" */
  title?: string;
  /** @example "covid 25" */
  sortTitle?: string;
  /** @example 1 */
  seasonCount?: number;
  /** @example "upcoming" */
  status?: string;
  /** @example "The thread is picked up again by Marianne Schmidt which ..." */
  overview?: string;
  /** @example "CBS" */
  network?: string;
  /** @example "02:15" */
  airTime?: string;
  images?: {
    /** @example "banner" */
    coverType?: string;
    /** @example "/sonarr/MediaCoverProxy/6467f05d9872726ad08cbf920e5fee4bf69198682260acab8eab5d3c2c958e92/5c8f116c6aa5c.jpg" */
    url?: string;
  }[];
  /** @example "https://artworks.thetvdb.com/banners/posters/5c8f116129983.jpg" */
  remotePoster?: string;
  seasons?: {
    /** @example 1 */
    seasonNumber?: number;
    /** @example true */
    monitored?: boolean;
  }[];
  /** @example 2015 */
  year?: number;
  path?: string;
  profileId?: number;
  languageProfileId?: number;
  seasonFolder?: boolean;
  monitored?: boolean;
  useSceneNumbering?: boolean;
  runtime?: number;
  /** @example 12345 */
  tvdbId?: number;
  tvRageId?: number;
  tvMazeId?: number;
  firstAired?: string;
  lastInfoSync?: string | null;
  seriesType?: string;
  cleanTitle?: string;
  imdbId?: string;
  titleSlug?: string;
  certification?: string;
  genres?: string[];
  tags?: string[];
  added?: string;
  ratings?: {
    votes?: number;
    value?: number;
  }[];
  qualityProfileId?: number;
  id?: number | null;
  rootFolderPath?: string | null;
  addOptions?: {
    ignoreEpisodesWithFiles?: boolean | null;
    ignoreEpisodesWithoutFiles?: boolean | null;
    searchForMissingEpisodes?: boolean | null;
  }[];
}

export interface UserSettingsNotifications {
  notificationTypes?: NotificationAgentTypes;
  emailEnabled?: boolean;
  pgpKey?: string | null;
  discordEnabled?: boolean;
  discordEnabledTypes?: number | null;
  discordIds?: string[] | null;
  pushbulletAccessToken?: string | null;
  pushoverApplicationToken?: string | null;
  pushoverUserKey?: string | null;
  pushoverSound?: string | null;
  telegramEnabled?: boolean;
  telegramBotUsername?: string | null;
  telegramChatId?: string | null;
  telegramMessageThreadId?: string | null;
  telegramSendSilently?: boolean | null;
}

export interface NotificationAgentTypes {
  discord?: number;
  email?: number;
  pushbullet?: number;
  pushover?: number;
  slack?: number;
  telegram?: number;
  webhook?: number;
  webpush?: number;
}

export type WatchProviders = {
  iso_3166_1?: string;
  link?: string;
  buy?: WatchProviderDetails[];
  flatrate?: WatchProviderDetails[];
}[];

export interface WatchProviderDetails {
  displayPriority?: number;
  logoPath?: string;
  id?: number;
  name?: string;
}

export interface Issue {
  /** @example 1 */
  id?: number;
  /** @example 1 */
  issueType?: number;
  media?: MediaInfo;
  createdBy?: User;
  modifiedBy?: User;
  comments?: IssueComment[];
}

export interface IssueComment {
  /** @example 1 */
  id?: number;
  user?: User;
  /** @example "A comment" */
  message?: string;
}

export interface DiscoverSlider {
  /** @example 1 */
  id?: number;
  /** @example 1 */
  type: number;
  title: string | null;
  isBuiltIn?: boolean;
  enabled: boolean;
  /** @example "1234" */
  data: string | null;
}

export interface WatchProviderRegion {
  iso_3166_1?: string;
  english_name?: string;
  native_name?: string;
}

export interface OverrideRule {
  id?: string;
}

export interface Certification {
  /** @example "PG-13" */
  certification: string;
  /** @example "Some material may be inappropriate for children under 13." */
  meaning?: string | null;
  /** @example 3 */
  order?: number | null;
}

/** @example {"certifications":{"US":[{"certification":"G","meaning":"All ages admitted","order":1},{"certification":"PG","meaning":"Some material may not be suitable for children under 10.","order":2}]}} */
export interface CertificationResponse {
  certifications?: Record<string, Certification[]>;
}
