<script lang="ts">
  interface Props {
    name: string;
    image: string | null;
    selected?: boolean;
    /** Small second line, e.g. the anime title in the selection view. */
    subtitle?: string;
    dimmed?: boolean;
    onclick: () => void;
    label?: string;
  }

  let { name, image, selected = false, subtitle, dimmed = false, onclick, label }: Props = $props();
</script>

<button
  type="button"
  class="card"
  class:selected
  class:dimmed
  aria-pressed={selected}
  title={label ?? name}
  {onclick}
>
  <span class="image">
    {#if image}
      <img src={image} alt="" loading="lazy" decoding="async" />
    {/if}
    <span class="check" aria-hidden="true">
      <svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg>
    </span>
  </span>
  <span class="name">{name}</span>
  {#if subtitle}
    <span class="subtitle">{subtitle}</span>
  {/if}
</button>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    min-width: 0;
  }

  .image {
    position: relative;
    display: block;
    aspect-ratio: 3 / 4;
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--surface-2);
    outline: 2px solid transparent;
    outline-offset: 2px;
    transition: outline-color 0.12s, transform 0.12s;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .card:hover .image {
    transform: translateY(-2px);
  }

  .card:focus-visible {
    outline: none;
  }

  .card:focus-visible .image {
    outline-color: var(--text-muted);
  }

  .selected .image {
    outline-color: var(--accent);
  }

  .check {
    position: absolute;
    top: 0.4rem;
    right: 0.4rem;
    display: grid;
    place-items: center;
    width: 1.4rem;
    height: 1.4rem;
    border-radius: 50%;
    background: var(--accent);
    opacity: 0;
    transform: scale(0.6);
    transition: opacity 0.12s, transform 0.12s;
  }

  .check svg {
    width: 0.9rem;
    height: 0.9rem;
    fill: none;
    stroke: #fff;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .selected .check {
    opacity: 1;
    transform: scale(1);
  }

  .name {
    font-size: 0.8rem;
    line-height: 1.25;
    display: -webkit-box;
    line-clamp: 2;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .selected .name {
    color: var(--accent);
    font-weight: 600;
  }

  .subtitle {
    font-size: 0.72rem;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: -0.2rem;
  }

  .dimmed:not(.selected) .name {
    color: var(--text-muted);
  }
</style>
