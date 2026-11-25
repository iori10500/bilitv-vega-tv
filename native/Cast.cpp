#include "Cast.h"
#include <arpa/inet.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <sys/socket.h>
#include <fcntl.h>
#include <unistd.h>
#include <cerrno>
#include <cstring>

namespace {
bool nonblocking(int fd) { return fd>=0 && fcntl(fd,F_SETFL,O_NONBLOCK)==0; }
std::string hex(const char* data, size_t n) {
  static const char digits[]="0123456789abcdef";
  std::string out(n*2,'0');
  for(size_t i=0;i<n;++i){auto b=static_cast<unsigned char>(data[i]);out[2*i]=digits[b>>4];out[2*i+1]=digits[b&15];}
  return out;
}
sockaddr_in address(in_addr ip,int port) {
  sockaddr_in a{}; a.sin_family=AF_INET;a.sin_addr=ip;a.sin_port=htons(port);return a;
}
}
namespace bilicast {
Cast::~Cast() noexcept {stop();}
void Cast::stop(){
  for(auto &p:clients) close(p.second.fd);
  clients.clear();
  if(udp>=0) close(udp);
  if(tcp>=0) close(tcp);
  udp=tcp=-1;
}
std::string Cast::start() {
  stop();
  ifaddrs* addrs=nullptr;
  if(getifaddrs(&addrs)) return "error:无法读取网络接口";
  local={};
  for(auto* i=addrs;i;i=i->ifa_next){
    if(!i->ifa_addr || !i->ifa_netmask || i->ifa_addr->sa_family!=AF_INET || !(i->ifa_flags&IFF_UP)) continue;
    if(strncmp(i->ifa_name,"wlan",4) && strncmp(i->ifa_name,"eth",3)) continue;
    local=reinterpret_cast<sockaddr_in*>(i->ifa_addr)->sin_addr;
    mask=reinterpret_cast<sockaddr_in*>(i->ifa_netmask)->sin_addr;
    break;
  }
  freeifaddrs(addrs);
  if(!local.s_addr)return "error:请连接 Wi-Fi 或以太网";
  auto fail=[this](const char* step){std::string result=std::string("error:")+step+" ("+std::to_string(errno)+")";stop();return result;};
  int yes=1;
  tcp=socket(AF_INET,SOCK_STREAM,0);
  if(!nonblocking(tcp))return fail("打开投屏端口失败");
  setsockopt(tcp,SOL_SOCKET,SO_REUSEADDR,&yes,sizeof(yes));
  auto addr=address(local,9958);
  if(bind(tcp,reinterpret_cast<sockaddr*>(&addr),sizeof(addr))){
    if(errno!=EADDRINUSE)return fail("绑定投屏端口失败");
    addr.sin_port=0;
    if(bind(tcp,reinterpret_cast<sockaddr*>(&addr),sizeof(addr)))return fail("绑定备用端口失败");
  }
  if(listen(tcp,8))return fail("监听投屏端口失败");
  socklen_t len=sizeof(addr);
  if(getsockname(tcp,reinterpret_cast<sockaddr*>(&addr),&len))return fail("读取投屏端口失败");
  udp=socket(AF_INET,SOCK_DGRAM,0);
  if(!nonblocking(udp))return fail("打开局域网发现失败");
  setsockopt(udp,SOL_SOCKET,SO_REUSEADDR,&yes,sizeof(yes));
  auto any=address({},1900);
  if(bind(udp,reinterpret_cast<sockaddr*>(&any),sizeof(any)))return fail("绑定发现端口失败");
  ip_mreq group{};
  inet_pton(AF_INET,"239.255.255.250",&group.imr_multiaddr);group.imr_interface=local;
  if(setsockopt(udp,IPPROTO_IP,IP_ADD_MEMBERSHIP,&group,sizeof(group)) ||
     setsockopt(udp,IPPROTO_IP,IP_MULTICAST_IF,&local,sizeof(local)))return fail("加入局域网发现失败");
  char ip[INET_ADDRSTRLEN]{};inet_ntop(AF_INET,&local,ip,sizeof(ip));
  return std::string(ip)+":"+std::to_string(ntohs(addr.sin_port));
}
bool Cast::sendUdp(std::string ip,double port,std::string data){
  in_addr dest{};if(!inet_pton(AF_INET,ip.c_str(),&dest))return false;
  auto to=address(dest,static_cast<int>(port));
  return sendto(udp,data.data(),data.size(),0,reinterpret_cast<sockaddr*>(&to),sizeof(to))==static_cast<ssize_t>(data.size());
}
void Cast::closePeer(double id){
  auto it=clients.find(static_cast<int>(id));if(it!=clients.end()){close(it->second.fd);clients.erase(it);}
}
bool Cast::sendTcp(double id,std::string bytes,bool finish){
  auto it=clients.find(static_cast<int>(id));
  if(it==clients.end() || bytes.size()%2 || it->second.out.size()+bytes.size()/2>262144)return false;
  auto digit=[](char c){return c>='a'? c-'a'+10:c-'0';};
  for(size_t i=0;i<bytes.size();i+=2)it->second.out.push_back(static_cast<char>((digit(bytes[i])<<4)|digit(bytes[i+1])));
  it->second.finish=finish;return true;
}
std::string Cast::poll(){
  if(tcp<0)return "";
  std::string result;
  char data[8192];sockaddr_in peer{};socklen_t len=sizeof(peer);
  for(int i=0;i<8;++i){
    auto n=recvfrom(udp,data,sizeof(data),0,reinterpret_cast<sockaddr*>(&peer),&len);
    if(n<0)break;
    if((peer.sin_addr.s_addr&mask.s_addr)!=(local.s_addr&mask.s_addr) || n<8 || strncmp(data,"M-SEARCH",8))continue;
    char ip[INET_ADDRSTRLEN];inet_ntop(AF_INET,&peer.sin_addr,ip,sizeof(ip));
    result+="U "+std::string(ip)+" "+std::to_string(ntohs(peer.sin_port))+" "+hex(data,n)+"\n";
  }
  int fd=accept(tcp,reinterpret_cast<sockaddr*>(&peer),&len);
  if(fd>=0){
    if(clients.size()>=8 || (peer.sin_addr.s_addr&mask.s_addr)!=(local.s_addr&mask.s_addr) || !nonblocking(fd))close(fd);
    else {
      char ip[INET_ADDRSTRLEN]{};
      inet_ntop(AF_INET,&peer.sin_addr,ip,sizeof(ip));
      clients.emplace(++serial,Peer{fd,{},false});
      result+="O "+std::to_string(serial)+" "+ip+"\n";
    }
  }
  for(auto it=clients.begin();it!=clients.end();){
    auto &p=it->second;bool closed=false;
    if(!p.out.empty()){
      auto n=send(p.fd,p.out.data(),p.out.size(),MSG_NOSIGNAL);
      if(n>0)p.out.erase(0,n);
      else if(errno!=EAGAIN && errno!=EINTR)closed=true;
    }
    if(p.finish && p.out.empty())closed=true;
    if(!closed && !p.finish){
      auto n=recv(p.fd,data,sizeof(data),0);
      if(n>0)result+="D "+std::to_string(it->first)+" "+hex(data,n)+"\n";
      else if(n==0 || (errno!=EAGAIN && errno!=EINTR))closed=true;
    }
    if(closed){result+="C "+std::to_string(it->first)+"\n";close(p.fd);it=clients.erase(it);}else ++it;
  }
  return result;
}
}
