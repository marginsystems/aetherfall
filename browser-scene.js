// The standalone build only needs one scene and a synchronous score event.
// This adapter keeps the game's Kestrel imports unchanged for editor users.
export class Scenes {
  constructor(factories) {
    this.factories = factories
  }

  async open(name) {
    this.close()
    const events = new EventTarget()
    const cleanup = []
    this.cleanup = cleanup
    const scope = {
      use(resource) {
        cleanup.push(() => resource.dispose?.())
        return resource
      },
      on(target, type, handler, options) {
        target.addEventListener(type, handler, options)
        cleanup.push(() => target.removeEventListener(type, handler, options))
      },
    }
    try {
      this.scene = await this.factories[name]({
        scope,
        events: {
          on(type, fn) {
            scope.on(events, type, event => fn(event.detail))
          },
          send(type, detail) {
            events.dispatchEvent(new CustomEvent(type, { detail }))
          },
        },
      })
    } catch (error) {
      this.close()
      throw error
    }
  }

  update(seconds) {
    this.scene?.update(seconds)
  }

  render() {
    this.scene?.render()
  }

  close() {
    this.scene = undefined
    for (const release of this.cleanup?.reverse() ?? []) release()
    this.cleanup = []
  }
}
