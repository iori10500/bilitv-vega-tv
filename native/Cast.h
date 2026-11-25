#pragma once
#include "generated/CastSpec.h"
#include <map>
#include <string>
#include <netinet/in.h>

namespace bilicast {
class Cast : public CastSpec {
public:
  ~Cast() noexcept override;
  std::string start() override;
  void stop() override;
  std::string poll() override;
  bool sendUdp(std::string ip, double port, std::string data) override;
  bool sendTcp(double id, std::string hex, bool finish) override;
  void closePeer(double id) override;
private:
  struct Peer { int fd; std::string out; bool finish = false; };
  int udp = -1, tcp = -1, serial = 0;
  in_addr local{}, mask{};
  std::map<int, Peer> clients;
};
}
