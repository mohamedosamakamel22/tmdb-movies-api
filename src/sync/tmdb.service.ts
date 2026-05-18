import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';

export interface TmdbGenre {
  id: number;
  name: string;
}

export interface TmdbMovie {
  id: number;
  title: string;
  original_title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  vote_average: number;
  vote_count: number;
  popularity: number;
  adult: boolean;
  original_language: string;
  genre_ids: number[];
}

export interface TmdbMovieDetail extends Omit<TmdbMovie, 'genre_ids'> {
  genres: TmdbGenre[];
  status: string;
  runtime: number | null;
  budget: number;
  revenue: number;
  tagline: string;
  homepage: string;
  imdb_id: string;
}

export interface TmdbPagedResponse<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}

@Injectable()
export class TmdbService {
  private readonly logger = new Logger(TmdbService.name);
  private readonly client: AxiosInstance;

  constructor(private readonly configService: ConfigService) {
    const readAccessToken = this.configService.get<string>('tmdb.readAccessToken');
    const apiKey = this.configService.get<string>('tmdb.apiKey');
    const baseUrl = this.configService.get<string>('tmdb.baseUrl');

    // Prefer Bearer token (v4 auth); fall back to API key query param
    const headers: Record<string, string> = readAccessToken
      ? { Authorization: `Bearer ${readAccessToken}` }
      : {};

    this.client = axios.create({
      baseURL: baseUrl,
      headers,
      params: readAccessToken ? {} : { api_key: apiKey },
      timeout: 10000,
    });

    this.client.interceptors.response.use(
      (res) => res,
      (error) => {
        this.logger.error(`TMDB API error: ${error.message}`, error.response?.data);
        throw error;
      },
    );
  }

  async getGenres(): Promise<TmdbGenre[]> {
    const response = await this.client.get<{ genres: TmdbGenre[] }>('/genre/movie/list');
    return response.data.genres;
  }

  async getPopularMovies(page = 1): Promise<TmdbPagedResponse<TmdbMovie>> {
    const response = await this.client.get<TmdbPagedResponse<TmdbMovie>>('/movie/popular', {
      params: { page },
    });
    return response.data;
  }

  async getTopRatedMovies(page = 1): Promise<TmdbPagedResponse<TmdbMovie>> {
    const response = await this.client.get<TmdbPagedResponse<TmdbMovie>>('/movie/top_rated', {
      params: { page },
    });
    return response.data;
  }

  async getNowPlayingMovies(page = 1): Promise<TmdbPagedResponse<TmdbMovie>> {
    const response = await this.client.get<TmdbPagedResponse<TmdbMovie>>('/movie/now_playing', {
      params: { page },
    });
    return response.data;
  }

  async getUpcomingMovies(page = 1): Promise<TmdbPagedResponse<TmdbMovie>> {
    const response = await this.client.get<TmdbPagedResponse<TmdbMovie>>('/movie/upcoming', {
      params: { page },
    });
    return response.data;
  }

  async getMovieDetails(tmdbId: number): Promise<TmdbMovieDetail> {
    const response = await this.client.get<TmdbMovieDetail>(`/movie/${tmdbId}`);
    return response.data;
  }

  async discoverMovies(params: Record<string, any> = {}, page = 1): Promise<TmdbPagedResponse<TmdbMovie>> {
    const response = await this.client.get<TmdbPagedResponse<TmdbMovie>>('/discover/movie', {
      params: { ...params, page },
    });
    return response.data;
  }
}
