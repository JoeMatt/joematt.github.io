// SPDX-License-Identifier: GPL-2.0-or-later
// Single cartridge libretro frontend. Buffers stay in the module until the next frame.
#include <libretro.h>
#include <emscripten.h>
#include <cstring>
#define API extern "C" EMSCRIPTEN_KEEPALIVE
static retro_system_av_info av;
static unsigned width, height, buttons, samples;
static retro_pixel_format format = RETRO_PIXEL_FORMAT_0RGB1555;
#ifdef JAGUAR
static constexpr unsigned maxWidth=1024, maxHeight=625;
static const char *cartPath="cart.j64";
#else
static constexpr unsigned maxWidth=320, maxHeight=256;
static const char *cartPath=nullptr;
#endif
static uint32_t pixels[maxWidth*maxHeight];
static int16_t sound[8192];
static bool environment(unsigned cmd, void *data) {
    switch (cmd) {
        case RETRO_ENVIRONMENT_SET_PIXEL_FORMAT:
            format = *static_cast<retro_pixel_format*>(data);
            return format <= RETRO_PIXEL_FORMAT_RGB565;
        case RETRO_ENVIRONMENT_GET_CAN_DUPE:
            *static_cast<bool*>(data) = true;
            return true;
        default: return false;
    }
}
static void video(const void *data, unsigned w, unsigned h, size_t pitch) {
    if (!data || w>maxWidth || h>maxHeight) return;
    width=w; height=h;
    for (unsigned y=0;y<h;y++) {
        auto row=static_cast<const uint8_t*>(data)+y*pitch;
        for (unsigned x=0;x<w;x++) {
            unsigned r,g,b;
            if (format==RETRO_PIXEL_FORMAT_XRGB8888) {
                unsigned p=reinterpret_cast<const uint32_t*>(row)[x];
                r=p>>16&255; g=p>>8&255; b=p&255;
            } else {
                unsigned p=reinterpret_cast<const uint16_t*>(row)[x];
                bool wide=format==RETRO_PIXEL_FORMAT_RGB565;
                r=((p>>(wide?11:10))&31)*255/31;
                g=wide?((p>>5)&63)*255/63:((p>>5)&31)*255/31;
                b=(p&31)*255/31;
            }
            pixels[y*w+x]=0xff000000|(b<<16)|(g<<8)|r;
        }
    }
}
static size_t batch(const int16_t *data,size_t frames) {
    if (frames <= 4096-samples) {
        memcpy(sound+2*samples,data,frames*4);
        samples+=frames;
    }
    return frames;
}
static void single(int16_t l,int16_t r) {int16_t pair[]={l,r};batch(pair,1);}
static int16_t input(unsigned port,unsigned device,unsigned index,unsigned id) {
    return !port && device==RETRO_DEVICE_JOYPAD && id<16 && ((buttons>>id)&1);
}
API int boot(void *data,size_t size) {
    retro_set_environment(environment);
    retro_set_input_poll([](){});
    retro_set_input_state(input);
    retro_set_video_refresh(video);
    retro_set_audio_sample(single);
    retro_set_audio_sample_batch(batch);
    retro_init();
    retro_game_info game={cartPath,data,size,nullptr};
    if (!retro_load_game(&game)) return 0;
    retro_get_system_av_info(&av);
    return 1;
}
API double fps(){return av.timing.fps;}
API double rate(){return av.timing.sample_rate;}
API unsigned frame(unsigned keys){buttons=keys;samples=0;retro_run();return samples;}
API unsigned cols(){return width;}
API unsigned rows(){return height;}
API void *image(){return pixels;}
API void *audio(){return sound;}
API size_t capacity(){return retro_serialize_size();}
API bool save(void *p,size_t n){return retro_serialize(p,n);}
API bool restore(void *p,size_t n){return n==retro_serialize_size() && retro_unserialize(p,n);}
