#include <Kepler/turbomodule/KeplerTurboModuleRegistration.h>
#include "Cast.h"
extern "C" __attribute__((visibility("default"))) void autoLinkKeplerTurboModulesV1() noexcept {
    KEPLER_REGISTER_TURBO_MODULE(bilicast, Cast);
}
